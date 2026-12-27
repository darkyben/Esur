import { DurableObject } from 'cloudflare:workers';
import type { GameSummary, Me } from '../engine/protocol';
import { hex, sha, type Env, type Res } from './index';

export interface User { id: string; name: string; account: boolean }
const err = (error: string, status = 400) => ({ error, status });
const cleanName = (n: string) => n.normalize('NFC').replace(/[\p{C}<>]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 20);
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/, /\.push\.apple\.com$/];
const b64u = (b: ArrayBuffer | Uint8Array | string) => btoa(typeof b === 'string' ? b : String.fromCharCode(...new Uint8Array(b as ArrayBuffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Annuaire unique : joueurs, sessions, liste des parties, notifications. Suffisant pour un groupe d'amis. */
export class Hub extends DurableObject<Env> {
  private sql = this.ctx.storage.sql;
  private hits = new Map<string, number[]>();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT NOT NULL, login TEXT UNIQUE, salt TEXT, hash TEXT, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS sessions (th TEXT PRIMARY KEY, uid TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS games (code TEXT PRIMARY KEY, created INTEGER NOT NULL, owner TEXT NOT NULL, summary TEXT);
      CREATE TABLE IF NOT EXISTS members (uid TEXT NOT NULL, code TEXT NOT NULL, waiting INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (uid, code));
      CREATE TABLE IF NOT EXISTS push (endpoint TEXT PRIMARY KEY, uid TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS inbox (uid TEXT PRIMARY KEY, body TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
  }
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
  async register(uid: string, key: string): Promise<Res<{ me: Me }>> {
    if (!/^[a-f0-9]{64}$/.test(key)) return err('Mot de passe invalide.');
    const u = this.one<{ name: string; login: string | null }>('SELECT name, login FROM users WHERE id = ?', uid); if (!u) return err('Joueur inconnu', 404);
    if (u.login) return err('Ce joueur a déjà un compte.');
    // La clé reçue est déjà étirée côté client (PBKDF2, 600 000 tours) : un sel et un SHA-256 suffisent ici.
    const salt = hex(crypto.getRandomValues(new Uint8Array(16))), hash = await sha(salt + key), login = u.name.toLowerCase();
    if (this.one('SELECT 1 AS x FROM users WHERE login = ?', login)) return err('Un compte porte déjà ce pseudo. Reviens avec un autre pseudo.', 409);
    this.sql.exec('UPDATE users SET login = ?, salt = ?, hash = ? WHERE id = ?', login, salt, hash, uid);
    return { ok: { me: { name: u.name, account: true } } };
  }
  async login(name: string, key: string, th: string, ip: string): Promise<Res<{ me: Me }>> {
    const login = cleanName(name).toLowerCase();
    if (this.limited('l' + login, 10) || this.limited('i' + ip, 30)) return err('Trop d’essais. Réessaie dans une heure.', 429);
    const u = this.one<{ id: string; name: string; salt: string; hash: string }>('SELECT id, name, salt, hash FROM users WHERE login = ?', login);
    const h = await sha((u?.salt ?? 'x') + key); if (!u || h !== u.hash) return err('Pseudo ou mot de passe incorrect.', 401);
    this.session(u.id, th); return { ok: { me: { name: u.name, account: true } } };
  }
  logout(th: string) { this.sql.exec('DELETE FROM sessions WHERE th = ?', th); }
  auth(th: string): User | null {
    const u = this.one<{ id: string; name: string; login: string | null }>('SELECT u.id, u.name, u.login FROM sessions s JOIN users u ON u.id = s.uid WHERE s.th = ?', th);
    return u && { id: u.id, name: u.name, account: !!u.login };
  }

  // ---------- Parties ----------
  reserve(uid: string, code: string): Res<true> {
    if (this.limited('c' + uid, 20)) return err('Trop de parties créées. Réessaie dans une heure.', 429);
    if (this.exists(code)) return err('Réessaie.', 409);
    this.sql.exec('INSERT INTO games VALUES (?, ?, ?, NULL)', code, Date.now(), uid); return { ok: true };
  }
  exists(code: string) { return !!this.one('SELECT 1 AS x FROM games WHERE code = ?', code); }
  /** Une partie met à jour sa ligne dans l'annuaire : qui y joue, et qui doit agir. */
  update(code: string, s: Omit<GameSummary, 'myTurn'>, members: { uid: string; waiting: boolean }[]) {
    this.sql.exec('UPDATE games SET summary = ? WHERE code = ?', JSON.stringify(s), code);
    this.sql.exec('DELETE FROM members WHERE code = ?', code);
    for (const m of members) this.sql.exec('INSERT OR REPLACE INTO members VALUES (?, ?, ?)', m.uid, code, m.waiting ? 1 : 0);
  }
  gamesOf(uid: string): GameSummary[] {
    return this.sql.exec<{ summary: string; waiting: number }>('SELECT g.summary, m.waiting FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND g.summary IS NOT NULL ORDER BY m.waiting DESC, g.created DESC LIMIT 30', uid)
      .toArray().map((r) => ({ ...JSON.parse(r.summary), myTurn: !!r.waiting }));
  }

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
