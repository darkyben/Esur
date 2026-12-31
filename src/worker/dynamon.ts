import type { Sql } from './clans';

/** Lecture du compteur : à raison d'un appel par minute, un seul PC reste très loin de cette limite. */
const PER_MINUTE = 30;
const PREFIX = 'dyn_esur_';
export type DynamonToken = { active: false } | { active: true; created: number; suffix: string };
export type DynamonCount = { ok: number } | { status: 401 } | { status: 429; retry: number };
/** Le jeton d'un en-tête `Authorization: Bearer …`, ou nul s'il n'en a pas la forme : inutile alors de réveiller l'annuaire. */
export const bearer = (header: string | null) => header?.match(/^Bearer +(dyn_esur_[A-Za-z0-9_-]{43})$/i)?.[1] ?? null;
const digest = async (t: string) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Jetons de Dynamon, l'îlot de notifications Windows : un par compte, qui ne sait lire que le nombre de parties où le joueur doit agir. Seule l'empreinte est gardée. */
export class Dynamon {
  private calls = new Map<string, { from: number; n: number }>();
  constructor(private sql: Sql) {
    sql.exec('CREATE TABLE IF NOT EXISTS dynamon (uid TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, created INTEGER NOT NULL, suffix TEXT NOT NULL);');
  }
  state(uid: string): DynamonToken {
    const r = this.sql.exec<{ created: number; suffix: string }>('SELECT created, suffix FROM dynamon WHERE uid = ?', uid).toArray()[0];
    return r ? { active: true, created: r.created, suffix: r.suffix } : { active: false };
  }
  /** Rend le jeton en clair, cette seule fois. Le précédent est remplacé par la même écriture. */
  async create(uid: string): Promise<string> {
    const raw = crypto.getRandomValues(new Uint8Array(32)), token = PREFIX + btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    this.sql.exec('INSERT OR REPLACE INTO dynamon (uid, hash, created, suffix) VALUES (?, ?, ?, ?)', uid, await digest(token), Date.now(), token.slice(-4));
    return token;
  }
  revoke(uid: string) { this.sql.exec('DELETE FROM dynamon WHERE uid = ?', uid); }
  /** Parties en cours où le joueur du jeton doit agir maintenant. Ni salon, ni invitation, ni revanche à choisir. */
  async count(token: string, now = Date.now()): Promise<DynamonCount> {
    const uid = this.sql.exec<{ uid: string }>('SELECT uid FROM dynamon WHERE hash = ?', await digest(token)).toArray()[0]?.uid;
    if (!uid) return { status: 401 };
    const c = this.calls.get(uid), w = c && now - c.from < 60e3 ? c : { from: now, n: 0 }; w.n++; this.calls.set(uid, w);
    if (w.n > PER_MINUTE) return { status: 429, retry: Math.max(1, Math.ceil((w.from + 60e3 - now) / 1000)) };
    const { n } = this.sql.exec<{ n: number }>("SELECT COUNT(*) AS n FROM members m JOIN games g ON g.code = m.code WHERE m.uid = ? AND m.waiting = 1 AND json_extract(g.summary, '$.status') = 'playing'", uid).toArray()[0];
    return { ok: Math.min(9999, n) };
  }
}
