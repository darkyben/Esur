import type { Duel, GameDuels, Near } from './duels';
import { featsAmong, type Feat } from './feats';
import type { Look } from './look';
import type { FactionId, GameMode } from './types';

/** Les parties finies d'un clan, telles que le serveur les donne. `m` : rang du membre dans `members`. */
export interface ClanSeat { m: number; seat: number; rank: number; won: boolean; quit: boolean; faction: FactionId }
export interface ClanGame {
  id: number; ended: number; mode: GameMode; map: string; turns: number; players: number; bots: number; seats: ClanSeat[];
  /** Seulement ce qui oppose deux membres, avec leurs rangs dans `members`. null : partie d'avant le replay. */
  duels: Duel[] | null; near: Near[]; /** le meilleur de chaque sorte */ feats?: Feat[];
  /** Présent si celui qui lit a joué cette partie : il peut en ouvrir le replay. */ code?: string;
}
export interface ClanMember extends Look { id: string; name: string; me?: true }
export interface ClanStats { clan: { id: string; name: string; banner?: string }; members: ClanMember[]; games: ClanGame[]; /** des parties restent à relire : redemander */ more: boolean }

export interface Filter { days: number; map: string; mode: string; bots: 'tous' | 'sans' | 'avec' }
export const NO_FILTER: Filter = { days: 0, map: '', mode: '', bots: 'tous' };
export const keep = (g: ClanGame, f: Filter, now: number) => (!f.days || g.ended > now - f.days * 864e5) && (!f.map || g.map === f.map) && (!f.mode || g.mode === f.mode) && (f.bots === 'tous' || (f.bots === 'sans') === !g.bots);

/** Ne garde d'une partie que ce qui oppose des membres. `at[place]` : le membre assis là, ou undefined. */
export function between(d: GameDuels, at: (number | undefined)[]): Pick<ClanGame, 'duels' | 'near' | 'feats'> {
  const swap = <T extends { a: number; b: number }>(l: T[]) => l.flatMap((x) => { const a = at[x.a], b = at[x.b]; return a === undefined || b === undefined ? [] : [{ ...x, a, b }]; });
  return { duels: d.from === null ? null : swap(d.duels), near: swap(d.near), ...(d.feats ? { feats: featsAmong(d.feats, at) } : {}) };
}

export interface Score { m: number; games: number; wins: number; avgRank: number | null; /** duels au classement */ ahead: number; behind: number; kill: number; lost: number; folks: Tallied<FactionId>[] }
export interface Tallied<K extends string = string> { k: K; games: number; wins: number }
/** Le total de `a` contre `b` sur toutes les parties. `index` : attaques choisies / attendues, null sans choix observé. */
export interface Aim extends Duel { games: number; /** éliminations */ outs: number; index: number | null; /** fourchette à 90 % */ low: number; high: number; solid: boolean }
export type Bond = 'jures' | 'obsession' | 'pacte' | 'froide' | 'maudits' | 'ordinaire' | 'attente';
export interface Relation {
  a: number; b: number; ab: Aim; ba: Aim;
  /** Parties communes, celles enregistrées, et celles où ils se sont battus. */ games: number; filmed: number; fought: number;
  turns: number; war: number;
  /** Part des tours de frontière commune passés à se battre, sur 100. Peu de tours : ramenée vers la moyenne du clan. null sans frontière. */ heat: number | null;
  bond: Bond; /** pour une obsession : celui qui vise */ by?: number;
  aheadA: number; aheadB: number; list: ClanGame[];
}
export interface Report { games: ClanGame[]; filmed: number; hits: number; dead: number; scores: Score[]; folks: Tallied<FactionId>[]; maps: (Tallied & { best: number[]; bestWins: number })[]; relations: Relation[] }

/** Sous ces seuils, on montre les chiffres mais on n'en tire aucun surnom. */
export const ENOUGH = { picks: 12, games: 4, turns: 10 };
const zero = (a: number, b: number): Duel => ({ a, b, hits: 0, won: 0, sent: 0, kill: 0, lost: 0, opp: 0, pick: 0, exp: 0, due: 0, back: 0, first: 0 });
const SUMS = ['hits', 'won', 'sent', 'kill', 'lost', 'opp', 'pick', 'exp', 'due', 'back'] as const;

/** Fourchette à 90 % de l'indice, en retirant au sort des parties entières : les attaques d'une même partie se ressemblent. Toujours le même tirage. */
function spread(rows: Duel[]): [number, number] {
  let r = 12345; const rand = (n: number) => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return Math.floor((r / 0x80000000) * n); }, out: number[] = [];
  for (let k = 0; k < 400; k++) { let p = 0, e = 0; for (let i = 0; i < rows.length; i++) { const x = rows[rand(rows.length)]; p += x.pick; e += x.exp; } out.push(p / e); }
  out.sort((x, y) => x - y); return [out[20], out[379]];
}
function aimOf(a: number, b: number, rows: Duel[]): Aim {
  const s = zero(a, b); for (const x of rows) { for (const k of SUMS) s[k] += x[k]; if (x.top && (!s.top || x.top[3] + x.top[4] > s.top[3] + s.top[4])) s.top = x.top; }
  const seen = rows.filter((x) => x.opp > 0), [low, high] = seen.length > 1 ? spread(seen) : [0, 0];
  return { ...s, games: seen.length, outs: rows.filter((x) => x.out).length, index: s.exp > 0 ? s.pick / s.exp : null, low, high, solid: s.opp >= ENOUGH.picks && seen.length >= ENOUGH.games };
}
/** `x` finit devant `y` : un abandon passe derrière ceux qui sont restés. */
const ahead = (x: ClanSeat, y: ClanSeat) => (x.quit !== y.quit ? y.quit : x.rank < y.rank);
const tally = <K extends string>(rows: { k: K; won: boolean }[]): Tallied<K>[] => {
  const m = new Map<K, Tallied<K>>(); for (const { k, won } of rows) { const t = m.get(k) ?? { k, games: 0, wins: 0 }; m.set(k, t); t.games++; if (won) t.wins++; }
  return [...m.values()].sort((x, y) => y.games - x.games || y.wins - x.wins || x.k.localeCompare(y.k));
};

/** Tout ce que montre la page, pour les parties données. */
export function reportOf(count: number, games: ClanGame[]): Report {
  const all = Array.from({ length: count }, (_, m) => m), seatOf = (g: ClanGame, m: number) => g.seats.find((x) => x.m === m), picked = (x: ClanSeat) => (x.faction === 'aucun' ? [] : [{ k: x.faction, won: x.won }]);
  const scores = all.map((m): Score => {
    const mine = games.flatMap((g) => { const x = seatOf(g, m); return x ? [{ g, x }] : []; }), stayed = mine.filter(({ x }) => !x.quit), duels = games.flatMap((g) => g.duels ?? []);
    const rivals = mine.flatMap(({ g, x }) => g.seats.filter((y) => y.m !== m).map((y) => [ahead(x, y), ahead(y, x)] as const));
    return { m, games: mine.length, wins: mine.filter(({ x }) => x.won).length, avgRank: stayed.length ? stayed.reduce((s, { x }) => s + x.rank, 0) / stayed.length : null, ahead: rivals.filter((r) => r[0]).length, behind: rivals.filter((r) => r[1]).length,
      kill: duels.reduce((s, d) => s + (d.a === m ? d.kill : d.b === m ? d.lost : 0), 0), lost: duels.reduce((s, d) => s + (d.a === m ? d.lost : d.b === m ? d.kill : 0), 0), folks: tally(mine.flatMap(({ x }) => picked(x))) };
  }).sort((x, y) => Number(y.games > 0) - Number(x.games > 0) || y.wins - x.wins || (y.ahead - y.behind) - (x.ahead - x.behind) || x.m - y.m);
  const pairs = all.flatMap((a) => all.filter((b) => b > a).map((b) => ({ a, b, list: games.filter((g) => seatOf(g, a) && seatOf(g, b)) }))).filter((p) => p.list.length);
  const nearOf = (g: ClanGame, a: number, b: number) => g.near.find((n) => (n.a === a && n.b === b) || (n.a === b && n.b === a));
  const raw = pairs.map((p) => { const n = p.list.flatMap((g) => nearOf(g, p.a, p.b) ?? []); return { ...p, turns: n.reduce((s, x) => s + x.turns, 0), war: n.reduce((s, x) => s + x.war, 0) }; });
  const turns = raw.reduce((s, x) => s + x.turns, 0), mean = turns ? raw.reduce((s, x) => s + x.war, 0) / turns : 0;
  const relations = raw.map(({ a, b, list, turns, war }): Relation => {
    const film = list.filter((g) => g.duels), rows = (x: number, y: number) => film.flatMap((g) => g.duels!.filter((d) => d.a === x && d.b === y)), ab = aimOf(a, b, rows(a, b)), ba = aimOf(b, a, rows(b, a));
    const firsts = film.map((g) => Math.min(...g.duels!.filter((d) => d.first && ((d.a === a && d.b === b) || (d.a === b && d.b === a))).map((d) => d.first))), fought = firsts.filter(Number.isFinite).length;
    const more = (x: Aim) => x.solid && x.index! >= 1.25 && x.low > 1, less = (x: Aim) => x.solid && x.index! <= 0.75 && x.high < 1, fixed = (x: Aim, y: Aim) => more(x) && x.index! >= 1.5 && !more(y);
    let bond: Bond = 'ordinaire', by: number | undefined;
    if (more(ab) && more(ba)) bond = 'jures';
    else if (fixed(ab, ba) || fixed(ba, ab)) { bond = 'obsession'; by = fixed(ab, ba) ? a : b; }
    else if (less(ab) && less(ba)) bond = 'pacte';
    else if (turns >= 2 * ENOUGH.turns && war / turns <= 0.1) bond = 'froide';
    else if (film.length >= ENOUGH.games && firsts.filter((t) => t <= 3).length * 2 >= film.length) bond = 'maudits';
    else if (turns < ENOUGH.turns || film.length < 2) bond = 'attente';
    const order = list.map((g) => [seatOf(g, a)!, seatOf(g, b)!] as const);
    return { a, b, ab, ba, games: list.length, filmed: film.length, fought, turns, war, heat: turns ? Math.round((100 * (war + 15 * mean)) / (turns + 15)) : null, bond, ...(by === undefined ? {} : { by }), aheadA: order.filter(([x, y]) => ahead(x, y)).length, aheadB: order.filter(([x, y]) => ahead(y, x)).length, list };
  }).sort((x, y) => (y.heat ?? -1) - (x.heat ?? -1) || y.ab.hits + y.ba.hits - x.ab.hits - x.ba.hits || y.games - x.games);
  const maps = tally(games.map((g) => ({ k: g.map, won: false }))).map((t) => {
    const w = all.map((m) => games.filter((g) => g.map === t.k && seatOf(g, m)?.won).length), bestWins = Math.max(0, ...w); return { ...t, bestWins, best: bestWins ? all.filter((m) => w[m] === bestWins) : [] };
  });
  return { games, filmed: games.filter((g) => g.duels).length, hits: relations.reduce((s, r) => s + r.ab.hits + r.ba.hits, 0), dead: relations.reduce((s, r) => s + r.ab.kill + r.ab.lost + r.ba.kill + r.ba.lost, 0), scores, folks: tally(games.flatMap((g) => g.seats.flatMap(picked))), maps, relations };
}
