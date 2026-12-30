import { cleanLook, type Look } from './look';
import type { GameEvent, GameState, WinBy } from './types';

/** Compteurs d'un joueur, cumulés tour après tour. */
export interface Tally { conquests: number; destroyed: number; lost: number; chests: number }
export const newTally = (count: number): Tally[] => Array.from({ length: count }, () => ({ conquests: 0, destroyed: 0, lost: 0, chests: 0 }));

/** Ajoute les événements d'un tour. Il faut la liste complète, pas celle vue par un joueur. */
export function addTally(t: Tally[], events: GameEvent[]) {
  for (const e of events) {
    if (e.k === 'coffre') t[e.p].chests++;
    if (e.k !== 'move') continue;
    if (e.result === 'conquete') t[e.p].conquests++;
    t[e.p].lost += e.lostA ?? 0; t[e.p].destroyed += e.lostD ?? 0;
    if (e.def >= 0 && e.def !== e.p) { t[e.def].lost += e.lostD ?? 0; t[e.def].destroyed += e.lostA ?? 0; }
  }
}

/** Un tour résumé en un caractère par territoire : le numéro du joueur, ou « . » pour un neutre. */
export const frameOf = (s: Pick<GameState, 'owner'>) => s.owner.map((o) => (o < 0 ? '.' : o)).join('');
export const countIn = (frame: string, p: number) => { let n = 0; for (const c of frame) if (c === String(p)) n++; return n; };

/** Rangs : le vainqueur, puis les survivants par territoires et armées, puis les éliminés, le dernier sorti d'abord. */
export function ranks(s: GameState): number[] {
  const score = s.players.map((pl, p) => {
    if (s.winner === p) return Infinity;
    if (!pl.alive) return pl.out ?? 0;
    let land = 0, armies = 0; s.owner.forEach((o, t) => { if (o === p) { land++; armies += s.armies[t]; } });
    return 1e6 + land * 1e6 + Math.min(armies, 999_999);
  });
  return score.map((v) => 1 + score.filter((x) => x > v).length);
}

/**
 * Qui choisit la carte de la revanche : les places données, du premier perdant au vainqueur.
 * D'abord les sortis (éliminés ou partis), le plus tôt en premier ; puis les autres, du plus petit score au plus grand.
 * `quits` : le tour de l'abandon par place, null si le joueur est resté. Une décimale (5,1 puis 5,2) départage un même tour. `land` : territoires tenus au début du tour de sortie.
 */
export function losersFirst(s: GameState, seats: number[], quits: (number | null)[], land: (p: number, turn: number) => number = () => 0): number[] {
  const rank = ranks(s), quit = (p: number) => quits[p] ?? null;
  const gone = (p: number) => quit(p) ?? (s.players[p].alive ? Infinity : s.players[p].out ?? 0);
  return seats.slice().sort((a, b) => {
    const x = gone(a), y = gone(b); if (x !== y) return x < y ? -1 : 1;
    if (x === Infinity) return rank[b] - rank[a] || a - b;
    return land(a, x) - land(b, x) || a - b; // éliminés le même tour
  });
}

/** Ce que l'on garde d'une partie finie, pour un joueur. */
export interface ResultRow {
  ended: number; humans: number; players: number; mode: string; turns: number; rank: number; won: boolean; quit: boolean;
  conquests: number; destroyed: number; lost: number; chests: number;
  by?: WinBy | null;
}
export interface Stats {
  games: number; wins: number; quits: number; streak: number; best: number; avgRank: number | null; fastest: number | null;
  turns: number; conquests: number; destroyed: number; lost: number; chests: number;
  modes: Record<string, { games: number; wins: number }>; sizes: Record<string, { games: number; wins: number }>;
}
/** Statistiques d'un joueur. `rows` va de la partie la plus ancienne à la plus récente. */
export function statsOf(rows: ResultRow[]): Stats {
  const s: Stats = { games: rows.length, wins: 0, quits: 0, streak: 0, best: 0, avgRank: null, fastest: null, turns: 0, conquests: 0, destroyed: 0, lost: 0, chests: 0, modes: {}, sizes: {} };
  let ranked = 0, sum = 0;
  for (const r of rows) {
    if (r.won) { s.wins++; s.streak++; s.best = Math.max(s.best, s.streak); if (r.by !== 'abandon') s.fastest = Math.min(s.fastest ?? Infinity, r.turns); /* gagner par abandon n'est pas gagner vite */ } else s.streak = 0;
    if (r.quit) s.quits++; else { ranked++; sum += r.rank; }
    s.turns += r.turns; s.conquests += r.conquests; s.destroyed += r.destroyed; s.lost += r.lost; s.chests += r.chests;
    for (const [box, k] of [[s.modes, r.mode], [s.sizes, String(r.players)]] as const) { const b = (box[k] ??= { games: 0, wins: 0 }); b.games++; if (r.won) b.wins++; }
  }
  if (ranked) s.avgRank = sum / ranked;
  return s;
}

/** Une ligne du classement. `rank` est nul tant que le joueur n'a fini aucune partie. */
export interface Ranked extends Look { /** identifiant public : ouvre le profil */ id?: string; rank: number | null; name: string; wins: number; losses: number; me?: boolean }
/** Comptes créés pour essayer le jeu : gardés, mais absents du classement. */
export const isTestName = (name: string) => /^(tests?|essai)([\s\d_.-]|$)/i.test(name);
/** Du meilleur au moins bon : le plus de victoires, puis le moins de défaites. À égalité parfaite, même rang. */
export function rankPlayers(rows: (Look & { id?: string; name: string; games: number; wins: number; me?: boolean })[]): Ranked[] {
  const list = rows.map((r): Ranked => ({ ...(r.id ? { id: r.id } : {}), rank: null, name: r.name, wins: r.wins, losses: r.games - r.wins, ...cleanLook(r), ...(r.me ? { me: true } : {}) })), played = (r: Ranked) => r.wins + r.losses > 0;
  list.sort((a, b) => Number(played(b)) - Number(played(a)) || b.wins - a.wins || a.losses - b.losses || a.name.localeCompare(b.name, 'fr'));
  list.forEach((r, i) => { const p = list[i - 1]; if (played(r)) r.rank = p && p.wins === r.wins && p.losses === r.losses ? p.rank : i + 1; });
  return list;
}
