import { DurableObject } from 'cloudflare:workers';
import { isMode } from '../engine/engine';
import { cleanLook, type Look } from '../engine/look';
import { cleanName, type Archive, type Clan, type Friends, type GameSummary, type Invite, type Me, type PastGame, type Profile, type PublicProfile, type SeatResult, type SoloReport, type StatScope, type Waiting } from '../engine/protocol';
import { isTestName, rankPlayers, statsOf, type Ranked, type ResultRow, type Tally } from '../engine/results';
import type { ClanStats } from '../engine/clanstats';
import type { GameDuels } from '../engine/duels';
import { Clans } from './clans';
import { ClanStatsStore } from './clanstats';
import { Dynamon } from './dynamon';
import { guestToLink } from './rattachement';
import { hex, sha, type Env, type Res } from './index';

export interface User { id: string; name: string; account: boolean; /** blason et couleur choisis */ look: Look }
const err = (error: string, status = 400) => ({ error, status });
const isKey = (k: string) => /^[a-f0-9]{64}$/.test(k);
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
/** Code de secours : 16 caractères tirés au hasard, affichés une seule fois. */
const newRecovery = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b, i) => (i && i % 4 === 0 ? '-' : '') + ALPHA[b % ALPHA.length]).join('');
const bareCode = (c: string) => c.toUpperCase().replace(/[^A-Z0-9]/g, '');
const int = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
/** Une partie finie, commune à tous ses joueurs. */
export interface Finished { code: string; solo: boolean; ended: number | null; mode: string; map: string; theme: string; turns: number; by: PastGame['by']; seats: SeatResult[] }
interface Cred extends Record<string, SqlStorageValue> { id: string; name: string; login: string | null; salt: string | null; hash: string | null; recovery: string | null; crest: string | null; color: string | null }
type Dressed = { crest: string | null; color: string | null };
/** Une ligne de l'annuaire, avec seulement les choix que le jeu connaît encore. */
const dress = <T extends Dressed>({ crest, color, ...r }: T) => ({ ...r, ...cleanLook({ crest, color }) });
type PastRow = { id: number; code: string; solo: number; ended: number; mode: string; map: string; theme: string; turns: number; rank: number; won: number; quit: number; by: string | null; seats: string; seat: number };
const SCOPES: Record<StatScope, string> = { tous: '', amis: ' AND humans > 1', ia: ' AND humans = 1' };
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const b64u = (b: ArrayBuffer | Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Annuaire unique : joueurs, sessions, liste des parties, notifications. Suffisant pour un groupe d'amis. */
export class Hub extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private hits = new Map<string, number[]>();
  private clans!: Clans; private fights!: ClanStatsStore; private dynamon!: Dynamon;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, login TEXT UNIQUE, salt TEXT, hash TEXT, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS games (code TEXT PRIMARY KEY, created INTEGER NOT NULL, owner TEXT NOT NULL, summary TEXT);
      CREATE TABLE IF NOT EXISTS members (uid TEXT NOT NULL, code TEXT NOT NULL, waiting INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, code));
      CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS inbox (uid TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS results (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT NOT NULL, code TEXT NOT NULL, seat INTEGER NOT NULL, solo INTEGER NOT NULL, ended INTEGER NOT NULL,
        mode TEXT NOT NULL, map TEXT NOT NULL, theme TEXT NOT NULL, turns INTEGER NOT NULL, players INTEGER NOT NULL, humans INTEGER NOT NULL, rank INTEGER NOT NULL, won INTEGER NOT NULL, quit INTEGER NOT NULL, by TEXT,
        conquests INTEGER NOT NULL, destroyed INTEGER NOT NULL, lost INTEGER NOT NULL, chests INTEGER NOT NULL, seats TEXT NOT NULL, UNIQUE (uid, code));
      CREATE INDEX IF NOT EXISTS results_uid ON results (uid, ended);
      CREATE INDEX IF NOT EXISTS results_code ON results (code);
      CREATE TABLE IF NOT EXISTS archives (code TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS moved (uid TEXT PRIMARY KEY, dest TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS friends (uid TEXT NOT NULL, other TEXT NOT NULL, since INTEGER NOT NULL, PRIMARY KEY (uid, other));
      CREATE TABLE IF NOT EXISTS requests (src TEXT NOT NULL, dst TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (src, dst));
      CREATE INDEX IF NOT EXISTS requests_dst ON requests (dst);
      CREATE TABLE IF NOT EXISTS invites (uid TEXT NOT NULL, code TEXT NOT NULL, by TEXT NOT NULL, PRIMARY KEY (uid, code));
      CREATE INDEX IF NOT EXISTS invites_code ON invites (code);`);
    // Migrations d'un annuaire déjà en ligne : on ajoute des colonnes, on ne détruit rien.
    this.addColumn('users', 'crest', 'TEXT'); this.addColumn('users', 'color', 'TEXT');
    this.addColumn('users', 'pid', 'TEXT'); this.addColumn('users', 'link', 'TEXT');
    this.addColumn('users', 'recovery', 'TEXT'); if (this.addColumn('games', 'ended', 'INTEGER')) this.sql.exec("UPDATE games SET ended = created WHERE json_extract(summary, '$.status') = 'over'");
    this.clans = new Clans(this.sql, (uids, title, body, url) => this.tell(uids, title, body, url, 'clans')); this.clans.bzh(); this.fights = new ClanStatsStore(this.sql); this.dynamon = new Dynamon(this.sql);
    this.ctx.waitUntil(this.linkGuest());
  }
  /** Rattachement exceptionnel (rattachement.ts). Les parties restant à prévenir sont gardées : un échec est retenté au prochain démarrage. */
  private async linkGuest() {
    const key = 'rattachement', done = this.one('SELECT 1 AS x FROM kv WHERE k = ?', key), found = done ? null : guestToLink(this.sql), save = (v: unknown) => this.sql.exec('INSERT OR REPLACE INTO kv VALUES (?, ?)', key, JSON.stringify(v));
    if (found) save({ ...found, codes: this.absorb(found.from, found.to) });
    const kept = this.one<{ v: string }>('SELECT v FROM kv WHERE k = ?', key); if (!kept) return;
    const job = JSON.parse(kept.v) as { from: string; to: string; codes: string[] };
    for (const code of [...job.codes]) {
      const u = this.cred(job.to); if (!u) return;
      try { await this.env.GAME.getByName(code).reseat(job.from, job.to, u.name, cleanLook(u)); job.codes = job.codes.filter((c) => c !== code); save(job); }
      catch (e) { console.error(JSON.stringify({ rattachement: code, erreur: String(e) })); }
    }
  }
  /** L'adresse du jeu, pour signer les notifications envoyées hors d'une requête de partie. */
  private site = 'https://esur.darky-ben.workers.dev';
  private tell(uids: string[], title: string, body: string, url: string, tag: string) { if (uids.length) this.ctx.waitUntil(this.notify(uids, { title, body, url, tag }, this.site).catch((e) => console.error(JSON.stringify({ notif: String(e) })))); }
  private addColumn(table: string, col: string, type: string) { if (this.sql.exec<{ name: string }>(`SELECT name FROM pragma_table_info('${table}')`).toArray().some((c) => c.name === col)) return false; this.sql.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${type}`); return true; }
  private one<T extends Record<string, SqlStorageValue>>(q: string, ...a: SqlStorageValue[]): T | null { return this.sql.exec<T>(q, ...a).toArray()[0] ?? null; }
  /** Limite simple en mémoire : au plus `max` essais par heure. */
  private limited(key: string, max: number) { const now = Date.now(), l = (this.hits.get(key) ?? []).filter((t) => now - t < 3600e3); l.push(now); this.hits.set(key, l); if (this.hits.size > 5000) this.hits.clear(); return l.length > max; }
  private session(uid: string, th: string) { this.sql.exec('INSERT INTO sessions VALUES (?, ?, ?)', th, uid, Date.now()); }

  guest(name: string, th: string, ip: string): Res<{ me: Me }> {
    const n = cleanName(name); if (n.length < 2) return err('Choisis un pseudo d’au moins 2 caractères.');
    if (this.limited('g' + ip, 20)) return err('Trop de nouveaux joueurs depuis ici. Réessaie dans une heure.', 429);
    const id = crypto.randomUUID(); this.sql.exec('INSERT INTO users (id, name, created) VALUES (?, ?, ?)', id, n, Date.now()); this.session(id, th);
    return { ok: { me: { name: n, account: false } } };
  }
  /** Crée un compte. Un invité garde son identité, donc ses parties ; sinon un nouveau joueur est créé et connecté. */
  async register(uid: string | null, name: string, key: string, look: Look, th: string, ip: string): Promise<Res<{ me: Me; recovery: string }>> {
    const n = cleanName(name), login = n.toLowerCase();
    if (n.length < 2) return err('Choisis un identifiant d’au moins 2 caractères.');
    if (!isKey(key)) return err('Mot de passe invalide.');
    if (this.limited('g' + ip, 20)) return err('Trop de nouveaux comptes depuis ici. Réessaie dans une heure.', 429);
    // La clé reçue est déjà étirée côté client (PBKDF2, 600 000 tours) : un sel et un SHA-256 suffisent ici.
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), hash = await sha(salt + key), recovery = newRecovery(), rh = await sha(salt + bareCode(recovery));
    if (uid && this.cred(uid)?.login) return err('Tu as déjà un compte.');
    if (this.one('SELECT 1 AS x FROM users WHERE login = ?', login)) return err('Cet identifiant est déjà pris.', 409);
    if (uid) this.sql.exec('UPDATE users SET name = ?, login = ?, salt = ?, hash = ?, recovery = ? WHERE id = ?', n, login, salt, hash, rh, uid);
    else { const id = crypto.randomUUID(); this.sql.exec('INSERT INTO users (id, name, login, salt, hash, recovery, created) VALUES (?, ?, ?, ?, ?, ?, ?)', id, n, login, salt, hash, rh, Date.now()); this.session(id, th); uid = id; }
    return { ok: { me: { name: n, account: true, ...this.setLook(uid, look) }, recovery } };
  }
  async login(name: string, key: string, th: string, ip: string): Promise<Res<{ me: Me }>> {
    const login = cleanName(name).toLowerCase();
    if (this.limited('l' + login, 10) || this.limited('i' + ip, 30)) return err('Trop d’essais. Réessaie dans une heure.', 429);
    const u = this.one<Dressed & { id: string; name: string; salt: string; hash: string }>('SELECT id, name, salt, hash, crest, color FROM users WHERE login = ?', login);
    const h = await sha((u?.salt ?? 'x') + key); if (!u || h !== u.hash) return err('Identifiant ou mot de passe incorrect.', 401);
    this.session(u.id, th); return { ok: { me: { name: u.name, account: true, ...cleanLook(u) } } };
  }
  private cred(uid: string) { return this.one<Cred>('SELECT id, name, login, salt, hash, recovery, crest, color FROM users WHERE id = ?', uid); }
  /** Mot de passe oublié : le code de secours en fixe un nouveau, ferme les autres sessions et sert une seule fois. */
  async reset(name: string, code: string, key: string, th: string, ip: string): Promise<Res<{ me: Me; recovery: string }>> {
    const login = cleanName(name).toLowerCase();
    if (this.limited('r' + login, 10) || this.limited('i' + ip, 30)) return err('Trop d’essais. Réessaie dans une heure.', 429);
    if (!isKey(key)) return err('Mot de passe invalide.');
    const u = this.one<Cred>('SELECT id, name, login, salt, hash, recovery, crest, color FROM users WHERE login = ?', login), rh = await sha((u?.salt ?? 'x') + bareCode(code));
    if (!u?.recovery || rh !== u.recovery) return err('Identifiant ou code de secours incorrect.', 401);
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), recovery = newRecovery(), hash = await sha(salt + key), next = await sha(salt + bareCode(recovery));
    // Relu après les calculs : un même code ne peut pas servir deux fois en parallèle.
    if (this.cred(u.id)?.recovery !== rh) return err('Ce code de secours vient de servir.', 409);
    this.sql.exec('UPDATE users SET salt = ?, hash = ?, recovery = ? WHERE id = ?', salt, hash, next, u.id);
    this.sql.exec('DELETE FROM sessions WHERE uid = ?', u.id); this.session(u.id, th);
    return { ok: { me: { name: u.name, account: true, ...cleanLook(u) }, recovery } };
  }
  /** Change le pseudo ou le mot de passe. Un compte doit redonner son mot de passe ; un invité n'en a pas. */
  async edit(uid: string, th: string, e: { name: string; key: string; newKey: string }): Promise<Res<{ me: Me }>> {
    const u = this.cred(uid), n = cleanName(e.name); if (!u) return err('Joueur inconnu', 404);
    if (n.length < 2) return err('Choisis un pseudo d’au moins 2 caractères.');
    if (!u.login) { this.sql.exec('UPDATE users SET name = ? WHERE id = ?', n, uid); return { ok: { me: { name: n, account: false, ...cleanLook(u) } } }; }
    if (this.limited('e' + uid, 15)) return err('Trop d’essais. Réessaie dans une heure.', 429);
    if (!isKey(e.newKey)) return err('Mot de passe invalide.');
    if ((await sha(u.salt + e.key)) !== u.hash) return err('Mot de passe incorrect.', 401);
    const hash = await sha(u.salt + e.newKey), login = n.toLowerCase();
    if (this.one('SELECT 1 AS x FROM users WHERE login = ? AND id <> ?', login, uid)) return err('Un compte porte déjà ce pseudo.', 409);
    this.sql.exec('UPDATE users SET name = ?, login = ?, hash = ? WHERE id = ?', n, login, hash, uid);
    // Même pseudo : c'est un changement de mot de passe, les autres appareils devront se reconnecter.
    if (login === u.login) this.logoutOthers(uid, th);
    return { ok: { me: { name: n, account: true, ...cleanLook(u) } } };
  }
  /** Enregistre le blason et la couleur. Un choix absent ou inconnu revient à la valeur par défaut. */
  setLook(uid: string, l: Look): Look {
    const look = cleanLook(l); this.sql.exec('UPDATE users SET crest = ?, color = ? WHERE id = ?', look.crest ?? null, look.color ?? null, uid); return look;
  }
  async renewRecovery(uid: string, key: string): Promise<Res<{ recovery: string }>> {
    const u = this.cred(uid); if (!u?.login) return err('Crée d’abord un compte.');
    if (this.limited('e' + uid, 15)) return err('Trop d’essais. Réessaie dans une heure.', 429);
    if ((await sha(u.salt + key)) !== u.hash) return err('Mot de passe incorrect.', 401);
    const recovery = newRecovery(); this.sql.exec('UPDATE users SET recovery = ? WHERE id = ?', await sha(u.salt + bareCode(recovery)), uid);
    return { ok: { recovery } };
  }
  logoutOthers(uid: string, th: string) { return this.sql.exec('DELETE FROM sessions WHERE uid = ? AND th <> ? RETURNING th', uid, th).toArray().length; }
  /** Verse un joueur invité dans un compte. Rend les parties où il faut changer l'occupant de la place. */
  absorb(from: string, to: string): string[] {
    const codes = this.sql.exec<{ code: string }>('SELECT code FROM members WHERE uid = ? UNION SELECT code FROM results WHERE uid = ? AND solo = 0 UNION SELECT code FROM invites WHERE uid = ?', from, from, from).toArray().map((r) => r.code);
    this.sql.exec('INSERT OR REPLACE INTO moved VALUES (?, ?)', from, to); this.sql.exec('UPDATE moved SET dest = ? WHERE dest = ?', to, from);
    this.sql.exec('UPDATE OR IGNORE results SET uid = ? WHERE uid = ?', to, from);
    this.sql.exec('UPDATE games SET owner = ? WHERE owner = ?', to, from); this.sql.exec('UPDATE push SET uid = ? WHERE uid = ?', to, from);
    for (const [t, a, b] of [['friends', 'uid', 'other'], ['requests', 'src', 'dst']]) {
      this.sql.exec(`UPDATE OR IGNORE ${t} SET ${a} = ? WHERE ${a} = ?`, to, from); this.sql.exec(`UPDATE OR IGNORE ${t} SET ${b} = ? WHERE ${b} = ?`, to, from);
      this.sql.exec(`DELETE FROM ${t} WHERE ${a} = ? OR ${b} = ? OR ${a} = ${b}`, from, from);
    }
    this.clans.absorb(from, to);
    // Deux amis de part et d'autre : la demande en attente n'a plus d'objet.
    this.sql.exec('DELETE FROM requests WHERE EXISTS (SELECT 1 FROM friends f WHERE f.uid = requests.src AND f.other = requests.dst)');
    this.sql.exec('DELETE FROM sessions WHERE uid = ?', from);
    return codes;
  }
  logout(th: string) { this.sql.exec('DELETE FROM sessions WHERE th = ?', th); }
  auth(th: string): User | null {
    const u = this.one<Dressed & { id: string; name: string; login: string | null }>('SELECT u.id, u.name, u.login, u.crest, u.color FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ?', th);
    return u && { id: u.id, name: u.name, account: !!u.login, look: cleanLook(u) };
  }

  /** Identité à jour de plusieurs joueurs : un invité a pu rejoindre un compte ou changer de pseudo depuis. */
  people(uids: string[]): (User | null)[] {
    return uids.map((x) => { const uid = this.one<{ dest: string }>('SELECT dest FROM moved WHERE uid = ?', x)?.dest ?? x, u = this.cred(uid); return u && { id: u.id, name: u.name, account: !!u.login, look: cleanLook(u) }; });
  }

  // ---------- Parties ----------
  reserve(uid: string, code: string): Res<true> {
    if (this.limited('c' + uid, 20)) return err('Trop de parties créées. Réessaie dans une heure.', 429);
    if (this.exists(code)) return err('Réessaie.', 409);
    this.sql.exec('INSERT INTO games (code, created, owner) VALUES (?, ?, ?)', code, Date.now(), uid); return { ok: true };
  }
  exists(code: string) { return !!this.one('SELECT 1 AS x FROM games WHERE code = ?', code); }
  /** Une partie met à jour sa ligne dans l'annuaire : qui y joue, et qui doit agir. */
  update(code: string, s: Omit<GameSummary, 'myTurn'>, members: { uid: string; waiting: boolean }[], invited: { uid: string; by: string }[] = []) {
    this.sql.exec('UPDATE games SET summary = ? WHERE code = ?', JSON.stringify(s), code);
    if (s.status === 'over') this.sql.exec('UPDATE games SET ended = ? WHERE code = ? AND ended IS NULL', Date.now(), code);
    this.sql.exec('DELETE FROM members WHERE code = ?', code);
    for (const m of members) this.sql.exec('INSERT OR REPLACE INTO members VALUES (?, ?, ?)', m.uid, code, m.waiting ? 1 : 0);
    this.sql.exec('DELETE FROM invites WHERE code = ?', code);
    for (const i of invited) this.sql.exec('INSERT OR REPLACE INTO invites VALUES (?, ?, ?)', i.uid, code, i.by);
  }
  /** Salon annulé avant le début. */
  drop(code: string) { for (const t of ['games', 'members', 'invites']) this.sql.exec(`DELETE FROM ${t} WHERE code = ?`, code); }
  invitesOf(uid: string): Invite[] {
    return this.sql.exec<{ code: string; by: string; summary: string }>('SELECT i.code, i.by, g.summary FROM invites i JOIN games g ON g.code = i.code WHERE i.uid = ? ORDER BY g.created DESC LIMIT 20', uid).toArray()
      .map((r) => { const s = JSON.parse(r.summary); return { code: r.code, by: r.by, map: s.map, mode: s.mode, names: s.names }; });
  }
  activeOf(uid: string) { return this.sql.exec<{ code: string }>("SELECT m.code FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND json_extract(g.summary, '$.status') <> 'over'", uid).toArray().map((r) => r.code); }
  /** Parties en cours, et celles finies depuis moins d'une semaine. Les autres sont dans l'historique. */
  gamesOf(uid: string): GameSummary[] {
    return this.sql.exec<{ summary: string; waiting: number }>('SELECT g.summary, m.waiting FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND g.summary IS NOT NULL AND (g.ended IS NULL OR g.ended > ?) ORDER BY m.waiting DESC, g.created DESC LIMIT 30', uid, Date.now() - 7 * 864e5)
      .toArray().map((r) => ({ ...JSON.parse(r.summary), myTurn: !!r.waiting }));
  }
  /** Les parties qui attendent ce joueur, sur la même période que `gamesOf`. Relu souvent : une seule requête. */
  waitingOf(uid: string): Waiting[] {
    return this.sql.exec<{ code: string; deadline: number | null }>("SELECT m.code, json_extract(g.summary, '$.deadline') AS deadline FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND m.waiting = 1 AND g.summary IS NOT NULL AND (g.ended IS NULL OR g.ended > ?)", uid, Date.now() - 7 * 864e5).toArray();
  }

  // ---------- Amis ----------
  private areFriends(a: string, b: string) { return !!this.one('SELECT 1 AS x FROM friends WHERE uid = ? AND other = ?', a, b); }
  private befriend(a: string, b: string) {
    const now = Date.now(); for (const [x, y] of [[a, b], [b, a]]) { this.sql.exec('INSERT OR IGNORE INTO friends VALUES (?, ?, ?)', x, y, now); this.sql.exec('DELETE FROM requests WHERE src = ? AND dst = ?', x, y); }
  }
  /** `pid` désigne un joueur aux autres ; `link` est secret et vaut accord de son propriétaire. */
  private nameAll() { this.sql.exec('UPDATE users SET pid = lower(hex(randomblob(8))), link = lower(hex(randomblob(10))) WHERE pid IS NULL'); }
  /** Ce qui attend une réponse : demandes d'ami et invitations dans un clan. */
  requestsOf(uid: string) { return this.one<{ n: number }>('SELECT COUNT(*) AS n FROM requests WHERE dst = ?', uid)!.n + this.clans.pending(uid); }
  friendsOf(uid: string): Friends {
    this.nameAll();
    const list = (q: string, ...a: string[]) => this.sql.exec<Dressed & { id: string; name: string }>(q, ...a).toArray().map(dress);
    return {
      requests: this.requestsOf(uid),
      link: this.one<{ link: string }>('SELECT link FROM users WHERE id = ?', uid)!.link,
      friends: this.sql.exec<Dressed & { id: string; name: string; games: number }>(`SELECT u.pid AS id, u.name, u.crest, u.color, (SELECT COUNT(*) FROM results a JOIN results b ON b.code = a.code WHERE a.uid = f.uid AND b.uid = f.other) AS games
        FROM friends f JOIN users u ON u.id = f.other WHERE f.uid = ? ORDER BY games DESC, u.name COLLATE NOCASE`, uid).toArray().map(dress),
      incoming: list('SELECT u.pid AS id, u.name, u.crest, u.color FROM requests r JOIN users u ON u.id = r.src WHERE r.dst = ? ORDER BY r.created DESC', uid),
      outgoing: list('SELECT u.pid AS id, u.name, u.crest, u.color FROM requests r JOIN users u ON u.id = r.dst WHERE r.src = ? ORDER BY r.created DESC', uid),
      known: list(`SELECT u.pid AS id, u.name, u.crest, u.color FROM (SELECT DISTINCT b.uid FROM members a JOIN members b ON b.code = a.code WHERE a.uid = ? UNION SELECT DISTINCT b.uid FROM results a JOIN results b ON b.code = a.code WHERE a.uid = ?) k JOIN users u ON u.id = k.uid
        WHERE u.id <> ? AND NOT EXISTS (SELECT 1 FROM friends f WHERE f.uid = ? AND f.other = u.id) AND NOT EXISTS (SELECT 1 FROM requests r WHERE (r.src = ? AND r.dst = u.id) OR (r.dst = ? AND r.src = u.id)) ORDER BY u.name COLLATE NOCASE LIMIT 12`, uid, uid, uid, uid, uid, uid),
    };
  }
  /** Demande par identifiant de compte ou par joueur déjà croisé ; immédiate avec un lien, ou si l'autre avait déjà demandé. */
  addFriend(me: User, by: { name?: unknown; id?: unknown; link?: unknown }, site: string): Res<{ name: string; friend: boolean }> {
    if (this.limited('f' + me.id, 40)) return err('Trop de demandes. Réessaie dans une heure.', 429);
    type U = { id: string; name: string }; const linked = typeof by.link === 'string';
    const u = linked ? this.one<U>('SELECT id, name FROM users WHERE link = ?', by.link as string) : typeof by.id === 'string' ? this.one<U>('SELECT id, name FROM users WHERE pid = ?', by.id) : this.one<U>('SELECT id, name FROM users WHERE login = ?', cleanName(String(by.name ?? '')).toLowerCase());
    if (!u) return err(linked ? 'Ce lien d’ami n’existe pas.' : 'Aucun compte ne porte cet identifiant. Envoie plutôt ton lien d’ami.', 404);
    if (u.id === me.id) return err(linked ? 'C’est ton propre lien : envoie-le à un ami.' : 'C’est toi !');
    if (this.areFriends(me.id, u.id)) return linked ? { ok: { name: u.name, friend: true } } : err(`${u.name} est déjà ton ami.`);
    const say = (title: string, body: string) => this.ctx.waitUntil(this.notify([u.id], { title, body, url: '/amis', tag: 'amis' }, site).catch((e) => console.error(JSON.stringify({ notif: String(e) }))));
    if (linked || this.one('SELECT 1 AS x FROM requests WHERE src = ? AND dst = ?', u.id, me.id)) { this.befriend(me.id, u.id); say(`${me.name} est ton ami`, 'Invite ton ami dans ta prochaine partie.'); return { ok: { name: u.name, friend: true } }; }
    if (this.sql.exec('INSERT OR IGNORE INTO requests VALUES (?, ?, ?) RETURNING src', me.id, u.id, Date.now()).toArray().length) say(`${me.name} veut être ton ami`, 'Accepte pour jouer ensemble.');
    return { ok: { name: u.name, friend: false } };
  }
  /** Retire un ami, refuse sa demande ou annule la sienne. */
  removeFriend(uid: string, pid: string) {
    const o = this.one<{ id: string }>('SELECT id FROM users WHERE pid = ?', pid)?.id; if (!o) return;
    this.sql.exec('DELETE FROM friends WHERE (uid = ? AND other = ?) OR (uid = ? AND other = ?)', uid, o, o, uid); this.sql.exec('DELETE FROM requests WHERE (src = ? AND dst = ?) OR (src = ? AND dst = ?)', uid, o, o, uid);
  }
  /** On n'invite que ses amis et les membres de ses clans. */
  invitable(uid: string, pids: unknown): { uid: string; name: string }[] {
    return (Array.isArray(pids) ? pids.slice(0, 40) : []).flatMap((p) => { const u = typeof p === 'string' ? this.one<{ id: string; name: string }>('SELECT u.id, u.name FROM users u WHERE u.pid = ? AND u.id <> ? AND (EXISTS (SELECT 1 FROM friends f WHERE f.uid = ? AND f.other = u.id) OR EXISTS (SELECT 1 FROM clan_members a JOIN clan_members b ON b.clan = a.clan WHERE a.uid = ? AND b.uid = u.id))', p, uid, uid, uid) : null; return u ? [{ uid: u.id, name: u.name }] : []; });
  }

  // ---------- Clans (voir clans.ts) ----------
  clansOf(uid: string) { return { ...this.clans.of(uid), requests: this.requestsOf(uid) }; }
  clanInvites(uid: string) { return this.clans.invites(uid); }
  clan(id: string, uid: string): Res<Clan> { const c = this.clans.view(id, uid); return c ? { ok: c } : err('Ce clan n’existe pas ou plus.', 404); }
  /** Parties du clan à relire avant d'en donner les statistiques. Réservé à ses membres. */
  clanMissing(id: string, uid: string): Res<string[]> {
    if (!this.clans.isMember(id, uid)) return err('Les statistiques d’un clan sont réservées à ses membres.', 403);
    return { ok: this.fights.missing(this.clans.members(id).map((m) => m.uid)) };
  }
  saveDuels(list: { code: string; duels: GameDuels }[]) { for (const x of list) this.fights.save(x.code, x.duels); }
  clanStats(id: string, uid: string, more: boolean): Res<ClanStats> {
    const clan = this.clans.view(id, uid); if (!clan?.member) return err('Les statistiques d’un clan sont réservées à ses membres.', 403);
    const ids = this.clans.members(id).map((m) => m.uid), people = ids.map((x) => { const u = this.one<Dressed & { pid: string; name: string }>('SELECT pid, name, crest, color FROM users WHERE id = ?', x)!; return { id: u.pid, name: u.name, ...cleanLook(u), ...(x === uid ? { me: true as const } : {}) }; });
    return { ok: { clan: { id, name: clan.name, banner: clan.banner }, members: people, games: this.fights.games(ids, uid), more } };
  }
  /** Une action sur un clan. `id` est nul pour en créer un ou entrer par un lien. */
  clanAct(uid: string, act: string, id: string | null, b: { name?: unknown; banner?: unknown; ids?: unknown; link?: unknown; admin?: unknown }, pid = ''): Res<Clan | true> {
    if (this.limited('k' + uid, 120)) return err('Trop d’actions. Réessaie dans une heure.', 429);
    const c = this.clans;
    switch (act) {
      case 'create': return this.cred(uid)?.login ? c.create(uid, b.name, b.banner) : err('Crée d’abord un compte : un clan se garde longtemps.', 403);
      case 'link': return c.join(uid, { link: b.link });
      case 'edit': return c.edit(id!, uid, b.name, b.banner);
      case 'invite': return c.invite(id!, uid, b);
      case 'join': return c.join(uid, { id: id! });
      case 'decline': c.decline(id!, uid); return { ok: true };
      case 'leave': c.leave(id!, uid); return { ok: true };
      case 'admin': return c.promote(id!, uid, pid, b.admin === true);
      case 'remove': return c.remove(id!, uid, pid);
    }
    return err('Introuvable', 404);
  }

  // ---------- Historique et statistiques ----------
  record(g: Finished, who: { uid: string; seat: number; tally: Tally | null }[]) {
    const ended = g.ended ?? this.one<{ created: number }>('SELECT created FROM games WHERE code = ?', g.code)?.created ?? Date.now(), humans = g.seats.filter((x) => !x.bot).length;
    for (const w of who) {
      const uid = this.one<{ dest: string }>('SELECT dest FROM moved WHERE uid = ?', w.uid)?.dest ?? w.uid, x = g.seats[w.seat], t = w.tally;
      this.sql.exec(`INSERT OR IGNORE INTO results (uid, code, seat, solo, ended, mode, map, theme, turns, players, humans, rank, won, quit, by, conquests, destroyed, lost, chests, seats) VALUES (${Array(20).fill('?').join()})`,
        uid, g.code, w.seat, g.solo ? 1 : 0, ended, g.mode, g.map, g.theme, g.turns, g.seats.length, humans, x.rank, x.rank === 1 && !x.quit ? 1 : 0, x.quit ? 1 : 0, g.by,
        t?.conquests ?? 0, t?.destroyed ?? 0, t?.lost ?? 0, t?.chests ?? 0, JSON.stringify(g.seats));
    }
  }
  /** Partie solo : jouée sur l'appareil, donc déclarée par lui. Elle ne compte que dans « Contre l'IA ». */
  recordSolo(uid: string, r: SoloReport): Res<true> {
    if (this.limited('s' + uid, 60)) return err('Trop de parties envoyées. Réessaie dans une heure.', 429);
    const a = r?.archive, n = Array.isArray(r?.seats) ? r.seats.length : 0;
    if (!/^S[a-z0-9]{4,12}$/.test(String(r?.id)) || n < 2 || n > 5 || !a || !Array.isArray(a.frames) || a.frames.length > 400 || !a.frames.every((f) => typeof f === 'string' && /^[.0-4]{1,1000}$/.test(f)) || !Array.isArray(a.tally) || a.tally.length !== n) return err('Partie illisible.');
    const seats = r.seats.map((x, i): SeatResult => ({ name: cleanName(String(x?.name ?? '')) || 'Joueur', bot: i > 0, rank: Math.max(1, int(x?.rank, n)), ...cleanLook(x), ...(i === 0 && x?.quit ? { quit: true } : {}) }));
    const tally = a.tally.map((t): Tally => ({ conquests: int(t?.conquests, 1e5), destroyed: int(t?.destroyed, 1e7), lost: int(t?.lost, 1e7), chests: int(t?.chests, 1e4) }));
    const map = String(a.map).replace(/[^a-z0-9-]/gi, '').slice(0, 40), code = `solo:${uid}:${r.id}`, now = Date.now(), ended = int(r.ended, now) || now;
    this.record({ code, solo: true, ended, mode: isMode(r.mode) ? r.mode : 'conquete', map, theme: r.theme === 'spatial' ? 'spatial' : 'fantastique', turns: int(r.turns, 1000), by: r.by === 'collines' || r.by === 'elimination' || r.by === 'mission' ? r.by : null, seats }, [{ uid, seat: 0, tally: tally[0] }]);
    this.sql.exec('INSERT OR IGNORE INTO archives VALUES (?, ?)', code, JSON.stringify({ map, from: Math.max(1, int(a.from, 1000)), frames: a.frames, tally } satisfies Archive));
    return { ok: true };
  }
  unrecorded(uid: string) {
    return this.sql.exec<{ code: string }>("SELECT m.code FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND json_extract(g.summary, '$.status') = 'over' AND NOT EXISTS (SELECT 1 FROM results r WHERE r.uid = m.uid AND r.code = m.code) LIMIT 20", uid).toArray().map((r) => r.code);
  }
  profile(uid: string): Profile {
    const u = this.one<Dressed & { name: string; login: string | null; recovery: string | null; created: number }>('SELECT name, login, recovery, created, crest, color FROM users WHERE id = ?', uid)!;
    const rows = this.rowsOf(uid), rivals = this.rivalsOf(uid).map(({ uid: _, pid, account, ...r }) => r);
    return { me: { name: u.name, account: !!u.login, ...cleanLook(u) }, since: u.created, recovery: !!u.recovery, rivals,
      stats: { tous: statsOf(rows), amis: statsOf(rows.filter((r) => r.humans > 1)), ia: statsOf(rows.filter((r) => r.humans === 1)) } };
  }
  private rowsOf(uid: string) { return this.sql.exec('SELECT ended, humans, players, mode, turns, rank, won, quit, conquests, destroyed, lost, chests, by FROM results WHERE uid = ? ORDER BY ended, id', uid).toArray().map((r) => ({ ...r, won: !!r.won, quit: !!r.quit }) as unknown as ResultRow); }
  /** Bilan face à chaque joueur : qui a fini devant l'autre dans les parties communes. */
  private rivalsOf(uid: string) {
    return this.sql.exec<Dressed & { uid: string; pid: string | null; account: number; name: string; games: number; wins: number; losses: number }>(`SELECT u.id AS uid, u.pid, u.login IS NOT NULL AS account, u.name, u.crest, u.color, COUNT(*) AS games, SUM(a.quit < b.quit OR (a.quit = b.quit AND a.rank < b.rank)) AS wins, SUM(a.quit > b.quit OR (a.quit = b.quit AND a.rank > b.rank)) AS losses
      FROM results a JOIN results b ON b.code = a.code AND b.uid <> a.uid JOIN users u ON u.id = b.uid WHERE a.uid = ? GROUP BY b.uid ORDER BY games DESC, wins DESC LIMIT 30`, uid).toArray().map(dress);
  }
  /** Profil d'un compte, lisible par tous. Ni code de secours, ni partie en cours, ni solo (déclaré par l'appareil, donc falsifiable). */
  publicProfile(viewer: string, pid: string): PublicProfile | null {
    const u = this.one<Dressed & { id: string; name: string; created: number }>('SELECT id, name, created, crest, color FROM users WHERE pid = ? AND login IS NOT NULL', pid); if (!u) return null;
    this.nameAll();
    return {
      name: u.name, ...cleanLook(u), since: u.created, me: u.id === viewer, clans: this.clans.cards(u.id), rank: this.ranking(viewer).find((r) => r.id === pid)?.rank ?? null,
      stats: statsOf(this.rowsOf(u.id).filter((r) => r.humans > 1)),
      maps: this.sql.exec<{ map: string; games: number; wins: number }>('SELECT map, COUNT(*) AS games, SUM(won) AS wins FROM results WHERE uid = ? AND humans > 1 GROUP BY map ORDER BY games DESC, wins DESC, map LIMIT 8', u.id).toArray(),
      rivals: this.rivalsOf(u.id).map(({ uid, pid: id, account, ...r }) => ({ ...r, ...(account && id ? { id } : {}), ...(uid === viewer ? { me: true } : {}) })),
      games: this.history(u.id, 'amis', '').games.slice(0, 10).map(({ id, code, solo, ...g }) => g),
    };
  }
  /** Tous les comptes. Seules comptent les parties en ligne à plusieurs humains : le solo est déclaré par l'appareil, donc falsifiable. */
  ranking(uid: string): Ranked[] {
    this.nameAll();
    const rows = this.sql.exec<Dressed & { id: string; pid: string; name: string; games: number; wins: number }>(`SELECT u.id, u.pid, u.name, u.crest, u.color, COUNT(r.id) AS games, COALESCE(SUM(r.won), 0) AS wins
      FROM users u LEFT JOIN results r ON r.uid = u.id AND r.solo = 0 AND r.humans > 1 WHERE u.login IS NOT NULL GROUP BY u.id`).toArray();
    return rankPlayers(rows.filter((r) => !isTestName(r.name)).map((r) => ({ id: r.pid, name: r.name, games: r.games, wins: r.wins, ...cleanLook(r), me: r.id === uid })));
  }
  private past(r: PastRow): PastGame {
    const seats: SeatResult[] = JSON.parse(r.seats); seats[r.seat].me = true;
    return { id: r.id, ended: r.ended, solo: !!r.solo, code: r.solo ? null : r.code, mode: r.mode as PastGame['mode'], map: r.map, theme: r.theme as PastGame['theme'], turns: r.turns, rank: r.rank, won: !!r.won, quit: !!r.quit, by: r.by as PastGame['by'], seats };
  }
  /** Du plus récent au plus ancien, par pages. `before` = « date-id » de la dernière ligne reçue. */
  history(uid: string, scope: string, before: string): { games: PastGame[]; next: string | null } {
    const f = Object.hasOwn(SCOPES, scope) ? SCOPES[scope as StatScope] : '', c = before.match(/^(\d{1,15})-(\d{1,12})$/), at = c ? Number(c[1]) : 9e15, id = c ? Number(c[2]) : 0;
    const rows = this.sql.exec<PastRow>(`SELECT * FROM results WHERE uid = ? AND (ended < ? OR (ended = ? AND id < ?))${f} ORDER BY ended DESC, id DESC LIMIT 21`, uid, at, at, id).toArray(), page = rows.slice(0, 20), last = page[19];
    return { games: page.map((r) => this.past(r)), next: rows.length > 20 ? `${last.ended}-${last.id}` : null };
  }
  pastGame(uid: string, id: number): { game: PastGame; archive: Archive | null } | null {
    const r = this.one<PastRow>('SELECT * FROM results WHERE id = ? AND uid = ?', id, uid); if (!r) return null;
    const a = this.one<{ body: string }>('SELECT body FROM archives WHERE code = ?', r.code);
    return { game: this.past(r), archive: a && JSON.parse(a.body) };
  }

  // ---------- Dynamon (voir dynamon.ts) ----------
  dynamonState(uid: string) { return this.dynamon.state(uid); }
  dynamonCreate(uid: string) { return this.dynamon.create(uid); }
  dynamonRevoke(uid: string) { this.dynamon.revoke(uid); }
  dynamonCount(token: string) { return this.dynamon.count(token); }

  // ---------- Notifications (Web Push, sans contenu chiffré : le service worker relit /api/inbox) ----------
  private async vapid(): Promise<{ jwk: JsonWebKey; pub: string }> {
    const r = this.one<{ v: string }>("SELECT v FROM kv WHERE k = 'vapid'"); if (r) return JSON.parse(r.v);
    const k = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const v = { jwk: (await crypto.subtle.exportKey('jwk', k.privateKey)) as JsonWebKey, pub: b64u((await crypto.subtle.exportKey('raw', k.publicKey)) as ArrayBuffer) };
    this.sql.exec("INSERT OR IGNORE INTO kv VALUES ('vapid', ?)", JSON.stringify(v));
    return JSON.parse(this.one<{ v: string }>("SELECT v FROM kv WHERE k = 'vapid'")!.v);
  }
  async pushKey() { return (await this.vapid()).pub; }
  subscribe(uid: string, endpoint: string): Res<true> {
    let u: URL; try { u = new URL(endpoint); } catch { return err('Abonnement invalide'); }
    if (u.protocol !== 'https:' || !PUSH_HOSTS.some((h) => h.test(u.hostname)) || endpoint.length > 1000) return err('Service de notification non pris en charge.');
    this.sql.exec('INSERT OR REPLACE INTO push VALUES (?, ?)', endpoint, uid); return { ok: true };
  }
  unsubscribe(uid: string, endpoint: string) { this.sql.exec('DELETE FROM push WHERE endpoint = ? AND uid = ?', endpoint, uid); }
  inbox(uid: string): unknown { const r = this.one<{ body: string }>('SELECT body FROM inbox WHERE uid = ?', uid); return r ? JSON.parse(r.body) : {}; }
  async notify(uids: string[], msg: { title: string; body: string; url: string; tag: string }, site: string) {
    const subs: string[] = [];
    for (const u of uids) { this.sql.exec('INSERT OR REPLACE INTO inbox VALUES (?, ?)', u, JSON.stringify(msg)); subs.push(...this.sql.exec<{ endpoint: string }>('SELECT endpoint FROM push WHERE uid = ? LIMIT 8', u).toArray().map((r) => r.endpoint)); }
    if (!subs.length) return;
    const v = await this.vapid(), key = await crypto.subtle.importKey('jwk', v.jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    await Promise.allSettled(subs.map(async (ep) => {
      const data = b64u('{"typ":"JWT","alg":"ES256"}') + '.' + b64u(JSON.stringify({ aud: new URL(ep).origin, exp: Math.floor(Date.now() / 1000) + 43200, sub: site }));
      const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(data));
      const r = await fetch(ep, { method: 'POST', headers: { ttl: '86400', urgency: 'normal', authorization: `vapid t=${data}.${b64u(sig)}, k=${v.pub}` } });
      if (r.status === 404 || r.status === 410) this.sql.exec('DELETE FROM push WHERE endpoint = ?', ep);
      else if (!r.ok) console.warn(JSON.stringify({ push: r.status }));
    }));
  }
}
