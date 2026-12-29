import { between, type ClanGame } from '../engine/clanstats';
import { DUELS_VERSION, type GameDuels } from '../engine/duels';

/** Les parties d'un clan les plus récentes prises en compte. */
const MAX_GAMES = 400;
type Row = { id: number; code: string; uid: string; seat: number; ended: number; mode: string; map: string; turns: number; players: number; humans: number; rank: number; won: number; quit: number; body: string | null };

/** Les combats de chaque partie finie, rangés dans l'annuaire en un court résumé, et ce qu'un clan en voit. */
export class ClanStatsStore {
  constructor(private sql: SqlStorage) { sql.exec('CREATE TABLE IF NOT EXISTS duels (code TEXT PRIMARY KEY, v INTEGER NOT NULL, body TEXT NOT NULL)'); }
  /** Parties en ligne finies où au moins deux de ces joueurs étaient assis, de la plus récente à la plus ancienne. */
  private codes(uids: string[]) {
    return this.sql.exec<{ code: string }>('SELECT code FROM results WHERE solo = 0 AND uid IN (SELECT value FROM json_each(?)) GROUP BY code HAVING COUNT(DISTINCT uid) > 1 ORDER BY MAX(ended) DESC LIMIT ?', JSON.stringify(uids), MAX_GAMES).toArray().map((r) => r.code);
  }
  /** Celles dont le résumé manque, ou date d'un ancien calcul. */
  missing(uids: string[]): string[] {
    return this.sql.exec<{ code: string }>('SELECT value AS code FROM json_each(?) WHERE value NOT IN (SELECT code FROM duels WHERE v = ?)', JSON.stringify(this.codes(uids)), DUELS_VERSION).toArray().map((r) => r.code);
  }
  save(code: string, d: GameDuels) { this.sql.exec('INSERT OR REPLACE INTO duels VALUES (?, ?, ?)', code, DUELS_VERSION, JSON.stringify(d)); }
  /** Les parties vues par `reader`, sans rien dire des joueurs qui ne sont pas du clan. */
  games(uids: string[], reader: string): ClanGame[] {
    const rows = this.sql.exec<Row>(`SELECT r.id, r.code, r.uid, r.seat, r.ended, r.mode, r.map, r.turns, r.players, r.humans, r.rank, r.won, r.quit, d.body FROM results r LEFT JOIN duels d ON d.code = r.code
      WHERE r.code IN (SELECT value FROM json_each(?)) AND r.uid IN (SELECT value FROM json_each(?)) ORDER BY r.ended DESC, r.code, r.seat`, JSON.stringify(this.codes(uids)), JSON.stringify(uids));
    const out = new Map<string, ClanGame>(), found = new Map<string, GameDuels | null>();
    for (const r of rows) {
      let g = out.get(r.code);
      if (!g) { out.set(r.code, (g = { id: r.id, ended: r.ended, mode: r.mode as ClanGame['mode'], map: r.map, turns: r.turns, players: r.players, bots: r.players - r.humans, seats: [], duels: null, near: [] })); found.set(r.code, r.body ? JSON.parse(r.body) : null); }
      g.seats.push({ m: uids.indexOf(r.uid), seat: r.seat, rank: r.rank, won: !!r.won, quit: !!r.quit, faction: found.get(r.code)?.factions[r.seat] ?? 'aucun' });
      if (r.uid === reader) g.code = r.code;
    }
    for (const [code, g] of out) { const d = found.get(code), at: number[] = []; for (const x of g.seats) at[x.seat] = x.m; if (d) Object.assign(g, between(d, at)); }
    return [...out.values()];
  }
}
