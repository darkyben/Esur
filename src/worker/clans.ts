import { bannerOf, cleanLook } from '../engine/look';
import { CLAN_MEMBERS, cleanClan, cleanName, type Clan, type ClanCard, type ClanInvite, type Clans as MyClans } from '../engine/protocol';
import type { Res } from './res';

type Val = string | number | null | ArrayBuffer;
/** Le strict nécessaire de la base d'un Durable Object, pour pouvoir tester ce fichier avec une autre. */
export interface Sql { exec<T extends Record<string, Val>>(q: string, ...a: any[]): { toArray(): T[] } }
type Say = (uids: string[], title: string, body: string, url: string) => void;
type Row = { id: string; name: string; banner: string | null; link: string; created: number };
const err = (error: string, status = 400) => ({ error, status });
const rnd = (bytes: number) => [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** Sans choix, la bannière tirée du premier nom est gardée : renommer le clan ne la change pas. */
const flag = (name: string, banner: unknown) => bannerOf(name, typeof banner === 'string' ? banner : undefined);
/** Un joueur ne peut pas être dans plus de clans. */
const MAX_CLANS = 20;
/** Demande de ben (2026-12-29), à titre exceptionnel : ces quatre joueurs sont admins de BZH sans avoir à accepter. */
const BZH = ['darky', 'cuicui', 'will', 'bambi'];

/** Les clans, rangés dans l'annuaire. Les admins invitent, renomment et changent le blason ; un clan a toujours au moins un admin. */
export class Clans {
  constructor(private sql: Sql, private say: Say) {
    sql.exec(`CREATE TABLE IF NOT EXISTS clans (id TEXT PRIMARY KEY, name TEXT NOT NULL, banner TEXT, link TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS clan_members (clan TEXT NOT NULL, uid TEXT NOT NULL, admin INTEGER NOT NULL DEFAULT 0, since INTEGER NOT NULL, PRIMARY KEY (clan, uid));
      CREATE INDEX IF NOT EXISTS clan_members_uid ON clan_members (uid);
      CREATE TABLE IF NOT EXISTS clan_invites (clan TEXT NOT NULL, uid TEXT NOT NULL, by TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY (clan, uid));
      CREATE INDEX IF NOT EXISTS clan_invites_uid ON clan_invites (uid);`);
  }
  private one<T extends Record<string, Val>>(q: string, ...a: any[]): T | null { return this.sql.exec<T>(q, ...a).toArray()[0] ?? null; }
  private row(id: string) { return this.one<Row>('SELECT * FROM clans WHERE id = ?', id); }
  private role(id: string, uid: string) { return this.one<{ admin: number }>('SELECT admin FROM clan_members WHERE clan = ? AND uid = ?', id, uid); }
  private count(id: string) { return this.one<{ n: number }>('SELECT COUNT(*) AS n FROM clan_members WHERE clan = ?', id)!.n; }
  private name(uid: string) { return this.one<{ name: string }>('SELECT name FROM users WHERE id = ?', uid)?.name ?? '?'; }
  private byPid(pid: unknown) { return typeof pid === 'string' ? this.one<{ id: string; name: string }>('SELECT id, name FROM users WHERE pid = ?', pid) : null; }
  private add(id: string, uid: string, admin = false) {
    this.sql.exec('INSERT OR IGNORE INTO clan_members VALUES (?, ?, ?, ?)', id, uid, admin ? 1 : 0, Date.now());
    this.sql.exec('DELETE FROM clan_invites WHERE clan = ? AND uid = ?', id, uid);
  }
  isMember(id: string, uid: string) { return !!this.role(id, uid); }
  members(id: string): { uid: string; admin: boolean }[] { return this.sql.exec<{ uid: string; admin: number }>('SELECT uid, admin FROM clan_members WHERE clan = ? ORDER BY since, uid', id).toArray().map((m) => ({ uid: m.uid, admin: !!m.admin })); }
  pending(uid: string) { return this.one<{ n: number }>('SELECT COUNT(*) AS n FROM clan_invites WHERE uid = ?', uid)!.n; }

  /** Un clan vu par `uid`. Tout joueur connecté voit les membres ; les invitations en attente et le lien restent entre admins. */
  view(id: string, uid: string): Clan | null {
    const c = this.row(id); if (!c) return null; const mine = this.role(id, uid), admin = !!mine?.admin;
    this.sql.exec('UPDATE users SET pid = lower(hex(randomblob(8))), link = lower(hex(randomblob(10))) WHERE pid IS NULL');
    type P = { uid: string; id: string; name: string; login: string | null; crest: string | null; color: string | null; admin: number };
    return {
      id, name: c.name, banner: bannerOf(c.name, c.banner ?? undefined), since: c.created, member: !!mine, admin,
      members: this.sql.exec<P>('SELECT u.id AS uid, u.pid AS id, u.name, u.login, u.crest, u.color, m.admin FROM clan_members m JOIN users u ON u.id = m.uid WHERE m.clan = ? ORDER BY m.admin DESC, u.name COLLATE NOCASE', id).toArray()
        .map((p) => ({ id: p.id, name: p.name, ...cleanLook(p), admin: !!p.admin, account: !!p.login, ...(p.uid === uid ? { me: true } : {}) })),
      ...(admin ? { link: c.link, invited: this.sql.exec<P>('SELECT u.pid AS id, u.name, u.crest, u.color FROM clan_invites i JOIN users u ON u.id = i.uid WHERE i.clan = ? ORDER BY i.created', id).toArray().map((p) => ({ id: p.id, name: p.name, ...cleanLook(p) })) } : {}),
    };
  }
  invites(uid: string): ClanInvite[] {
    return this.sql.exec<{ id: string; name: string; banner: string | null; by: string; members: number }>(`SELECT c.id, c.name, c.banner, COALESCE(u.name, '?') AS by, (SELECT COUNT(*) FROM clan_members m WHERE m.clan = c.id) AS members
      FROM clan_invites i JOIN clans c ON c.id = i.clan LEFT JOIN users u ON u.id = i.by WHERE i.uid = ? ORDER BY i.created DESC`, uid).toArray().map((r) => ({ id: r.id, name: r.name, banner: bannerOf(r.name, r.banner ?? undefined), by: r.by, members: r.members }));
  }
  /** Les clans d'un joueur, pour son profil public. */
  cards(uid: string): ClanCard[] {
    return this.sql.exec<{ id: string; name: string; banner: string | null; members: number }>('SELECT c.id, c.name, c.banner, (SELECT COUNT(*) FROM clan_members n WHERE n.clan = c.id) AS members FROM clan_members m JOIN clans c ON c.id = m.clan WHERE m.uid = ? ORDER BY m.since', uid).toArray().map((r) => ({ id: r.id, name: r.name, banner: bannerOf(r.name, r.banner ?? undefined), members: r.members }));
  }
  of(uid: string): MyClans {
    this.bzh();
    return { clans: this.sql.exec<{ clan: string }>('SELECT clan FROM clan_members WHERE uid = ? ORDER BY since', uid).toArray().map((r) => this.view(r.clan, uid)!), invites: this.invites(uid) };
  }

  create(uid: string, name: unknown, banner: unknown): Res<Clan> {
    const n = cleanClan(String(name ?? '')); if (n.length < 2) return err('Donne un nom d’au moins 2 caractères.');
    if (this.full(uid)) return err(`Tu es déjà dans ${MAX_CLANS} clans, c’est le maximum.`);
    const id = rnd(8); this.sql.exec('INSERT INTO clans VALUES (?, ?, ?, ?, ?)', id, n, flag(n, banner), rnd(10), Date.now()); this.add(id, uid, true);
    return { ok: this.view(id, uid)! };
  }
  private full(uid: string) { return this.one<{ n: number }>('SELECT COUNT(*) AS n FROM clan_members WHERE uid = ?', uid)!.n >= MAX_CLANS; }
  /** Rend une erreur si ce joueur n'est pas admin du clan. */
  private refuse(id: string, uid: string) { return !this.row(id) ? err('Ce clan n’existe pas.', 404) : !this.role(id, uid)?.admin ? err('Seuls les admins du clan peuvent faire ça.', 403) : null; }
  edit(id: string, uid: string, name: unknown, banner: unknown): Res<Clan> {
    const no = this.refuse(id, uid); if (no) return no;
    const n = cleanClan(String(name ?? '')); if (n.length < 2) return err('Donne un nom d’au moins 2 caractères.');
    this.sql.exec('UPDATE clans SET name = ?, banner = ? WHERE id = ?', n, flag(n, banner), id); return { ok: this.view(id, uid)! };
  }
  /** Invite des joueurs par leur identifiant public (`ids`) ou un compte par son identifiant de connexion (`name`). */
  invite(id: string, uid: string, by: { ids?: unknown; name?: unknown }): Res<Clan> {
    const no = this.refuse(id, uid); if (no) return no; type U = { id: string; name: string };
    const named = typeof by.name === 'string', found = named ? [this.one<U>('SELECT id, name FROM users WHERE login = ?', cleanName(by.name as string).toLowerCase())] : (Array.isArray(by.ids) ? by.ids.slice(0, CLAN_MEMBERS) : []).map((p) => this.byPid(p));
    if (named && !found[0]) return err('Aucun compte ne porte cet identifiant. Envoie plutôt le lien du clan.', 404);
    if (named && this.role(id, found[0]!.id)) return err(`${found[0]!.name} est déjà dans le clan.`);
    const fresh = found.filter((u): u is U => !!u && !this.role(id, u.id)).filter((u) => this.sql.exec('INSERT OR IGNORE INTO clan_invites VALUES (?, ?, ?, ?) RETURNING uid', id, u.id, uid, Date.now()).toArray().length > 0);
    if (fresh.length) this.say(fresh.map((u) => u.id), `Rejoins le clan ${this.row(id)!.name}`, `${this.name(uid)} t’invite. Touche pour répondre.`, '/clans');
    return { ok: this.view(id, uid)! };
  }
  /** Accepte une invitation (`id`), ou entre par le lien secret du clan (`link`). */
  join(uid: string, by: { id?: string; link?: unknown }): Res<Clan> {
    const c = by.id ? this.row(by.id) : typeof by.link === 'string' ? this.one<Row>('SELECT * FROM clans WHERE link = ?', by.link) : null;
    if (!c) return err(by.id ? 'Ce clan n’existe plus.' : 'Ce lien de clan ne marche plus.', 404);
    if (this.role(c.id, uid)) { this.sql.exec('DELETE FROM clan_invites WHERE clan = ? AND uid = ?', c.id, uid); return { ok: this.view(c.id, uid)! }; }
    if (by.id && !this.one('SELECT 1 AS x FROM clan_invites WHERE clan = ? AND uid = ?', c.id, uid)) return err('Cette invitation a été retirée.', 403);
    if (this.count(c.id) >= CLAN_MEMBERS) return err(`Ce clan est complet : ${CLAN_MEMBERS} membres au maximum.`, 409);
    if (this.full(uid)) return err(`Tu es déjà dans ${MAX_CLANS} clans, c’est le maximum.`);
    const admins = this.members(c.id).filter((m) => m.admin).map((m) => m.uid); this.add(c.id, uid);
    this.say(admins, `${this.name(uid)} rejoint ${c.name}`, 'Invite tout le clan dans ta prochaine partie.', '/clan/' + c.id);
    return { ok: this.view(c.id, uid)! };
  }
  decline(id: string, uid: string) { this.sql.exec('DELETE FROM clan_invites WHERE clan = ? AND uid = ?', id, uid); }
  /** Nomme ou retire un admin. */
  promote(id: string, uid: string, pid: string, admin: boolean): Res<Clan> {
    const no = this.refuse(id, uid); if (no) return no;
    const u = this.byPid(pid)?.id; if (!u || !this.role(id, u)) return err('Ce joueur n’est plus dans le clan.', 404);
    if (!admin && !this.members(id).some((m) => m.admin && m.uid !== u)) return err('Il faut au moins un admin : nomme quelqu’un d’autre d’abord.');
    this.sql.exec('UPDATE clan_members SET admin = ? WHERE clan = ? AND uid = ?', admin ? 1 : 0, id, u); return { ok: this.view(id, uid)! };
  }
  /** Retire un membre, ou annule son invitation. */
  remove(id: string, uid: string, pid: string): Res<Clan> {
    const no = this.refuse(id, uid); if (no) return no; const u = this.byPid(pid)?.id;
    if (u === uid) return err('Pour partir, utilise « Quitter le clan ».');
    if (u) { this.sql.exec('DELETE FROM clan_members WHERE clan = ? AND uid = ?', id, u); this.decline(id, u); } return { ok: this.view(id, uid)! };
  }
  /** Quitte le clan. Le plus ancien membre devient admin s'il n'y en a plus ; un clan vide disparaît. */
  leave(id: string, uid: string) { this.sql.exec('DELETE FROM clan_members WHERE clan = ? AND uid = ?', id, uid); this.settle(id); }
  private settle(id: string) {
    const left = this.members(id);
    if (!left.length) { this.sql.exec('DELETE FROM clans WHERE id = ?', id); this.sql.exec('DELETE FROM clan_invites WHERE clan = ?', id); }
    else if (!left.some((m) => m.admin)) this.sql.exec('UPDATE clan_members SET admin = 1 WHERE clan = ? AND uid = ?', id, left[0].uid);
  }
  /** Un invité rejoint un compte : ses clans le suivent. */
  absorb(from: string, to: string) {
    this.sql.exec('UPDATE clan_members SET admin = 1 WHERE uid = ? AND clan IN (SELECT clan FROM clan_members WHERE uid = ? AND admin = 1)', to, from);
    for (const t of ['clan_members', 'clan_invites']) { this.sql.exec(`UPDATE OR IGNORE ${t} SET uid = ? WHERE uid = ?`, to, from); this.sql.exec(`DELETE FROM ${t} WHERE uid = ?`, from); }
    this.sql.exec('UPDATE clan_invites SET by = ? WHERE by = ?', to, from);
    this.sql.exec('DELETE FROM clan_invites WHERE EXISTS (SELECT 1 FROM clan_members m WHERE m.clan = clan_invites.clan AND m.uid = clan_invites.uid)');
  }

  /**
   * Crée BZH une seule fois, avec ceux des quatre qui ont un compte. Le nom ne suffit pas pour les suivants, car n'importe qui peut le prendre :
   * un absent entre dès qu'il est ami d'un membre de BZH, ou qu'il a joué avec l'un d'eux. Chacun n'est ajouté qu'une fois : il peut ensuite partir.
   */
  bzh() {
    const kept = this.one<{ v: string }>("SELECT v FROM kv WHERE k = 'bzh'"); let { id, todo } = (kept ? JSON.parse(kept.v) : { id: '', todo: BZH }) as { id: string; todo: string[] };
    if (!todo.length || (kept && !this.row(id))) return;
    const found: [string, string][] = [];
    if (!kept) {
      if (!this.one("SELECT 1 AS x FROM users WHERE login = 'darky'")) return;
      id = rnd(8); this.sql.exec('INSERT INTO clans VALUES (?, ?, ?, ?, ?)', id, 'BZH', 'b-gwenn-ha-du', rnd(10), Date.now());
      for (const n of BZH) { const u = this.one<{ id: string }>('SELECT id FROM users WHERE login = ?', n); if (u) { this.add(id, u.id, true); found.push([n, u.id]); } }
    }
    for (const n of todo.filter((x) => !found.some(([f]) => f === x))) {
      const u = this.one<{ id: string }>(`SELECT u.id FROM users u WHERE lower(u.name) = ? AND (EXISTS (SELECT 1 FROM friends f JOIN clan_members m ON m.uid = f.other AND m.clan = ? WHERE f.uid = u.id)
        OR EXISTS (SELECT 1 FROM members a JOIN members b ON b.code = a.code JOIN clan_members m ON m.uid = b.uid AND m.clan = ? WHERE a.uid = u.id)) ORDER BY u.login IS NULL, u.created DESC LIMIT 1`, n, id, id);
      if (u) { this.add(id, u.id, true); found.push([n, u.id]); }
    }
    todo = todo.filter((n) => !found.some(([f]) => f === n));
    if (!kept || found.length) this.sql.exec("INSERT OR REPLACE INTO kv VALUES ('bzh', ?)", JSON.stringify({ id, todo }));
  }
}
