import { describe, expect, it } from 'vitest';
import { GENES, botOrders } from '../src/ai/bot';
import { MAPS, createGame, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState } from '../src/engine/engine';
import { duelsOf, type Duel } from '../src/engine/duels';
import { NO_FILTER, between, keep, reportOf, type ClanGame } from '../src/engine/clanstats';
import { NOBODY, ROBOT, featsAmong, type Feat } from '../src/engine/feats';
import { packTurn, startOf, unpack, type Packed } from '../src/engine/film';
import { anecdotesOf, recordsOf } from '../src/engine/records';

function play(seed: number, factions?: FactionId[]) {
  let s = createGame(4, seed, { mode: 'conquete', factions: !!factions, creep: true, mapId: 'gues' }, factions); const r = { rng: seed }, rand = () => nextRandom(r), start = startOf(s), turns: Packed[][] = []; let hits = 0, dead = 0;
  while (s.winner === null && turns.length < 25) {
    const res = resolveTurn(s, s.players.map((p, i) => (p.alive ? sanitize(s, i, botOrders(viewFor(s, i), GENES, rand)) : null)));
    for (const e of res.full) if (e.k === 'move' && e.def >= 0 && e.def !== e.p) { hits++; dead += e.lostA! + e.lostD!; }
    turns.push(packTurn(s, res)); s = res.state;
  }
  return { film: { ...start, turns, settings: s.settings }, factions: s.players.map((p) => p.faction), hits, dead };
}
const ALL = [999, 999, 999, 999], sum = (l: Duel[], f: (d: Duel) => number) => l.reduce((a, d) => a + f(d), 0);

/** Trois joueurs sur une vraie carte : la région 0 touche `b` et `c`. */
function bench(owner: Record<number, number>, turns: Packed[][], factions: FactionId[] = ['aucun', 'aucun', 'aucun'], held: (number | null)[] = [99, 99, 99], auto: [number, number][] = []) {
  const n = MAPS.gues.territories.length, s: GameState = createGame(3, 1, { mapId: 'gues' }), o = Array(n).fill(-1); for (const [t, p] of Object.entries(owner)) o[+t] = p;
  return duelsOf({ from: 1, owner: o, armies: Array(n).fill(9), turns, settings: s.settings }, factions, held, auto);
}
const [x, y, z] = MAPS.gues.territories.find((t) => t.adj.length >= 3)!.adj, home = MAPS.gues.territories.findIndex((t) => t.adj.length >= 3);
const hit = (from: number, to: number, p: number, def: number): Packed => ({ k: 'move', p, from, to, n: 3, result: 'echec', def, lostA: 2, lostD: 1, patch: [] });
const duel = (g: { duels: Duel[] }, a: number, b: number) => g.duels.find((d) => d.a === a && d.b === b);

describe('duels', () => {
  it('compte toutes les attaques entre joueurs, avec leurs pertes', () => {
    for (const seed of [1, 2, 3]) { const g = play(seed), d = duelsOf(g.film, g.factions, ALL).duels; expect(g.hits).toBeGreaterThan(5); expect(sum(d, (x) => x.hits)).toBe(g.hits); expect(sum(d, (x) => x.kill + x.lost)).toBe(g.dead); }
  });
  it('les choix attendus et observés s’équilibrent : chaque décision vaut 1 des deux côtés', () => {
    for (const seed of [4, 5]) { const g = play(seed), d = duelsOf(g.film, g.factions, ALL).duels; expect(sum(d, (x) => x.pick)).toBeGreaterThan(0); expect(sum(d, (x) => x.exp)).toBeCloseTo(sum(d, (x) => x.pick), 1); for (const x of d) expect(x.pick).toBeLessThanOrEqual(x.opp); }
  });
  it('corrige par la frontière : deux régions de B et une de C, B est attendu deux fois sur trois', () => {
    const g = bench({ [home]: 0, [x]: 1, [y]: 1, [z]: 2 }, [[hit(home, z, 0, 2), hit(home, x, 0, 1)]]);
    expect(duel(g, 0, 1)).toMatchObject({ opp: 1, pick: 0, exp: 0.667, hits: 1 }); expect(duel(g, 0, 2)).toMatchObject({ opp: 1, pick: 1, exp: 0.333, hits: 1 }); // seul le premier ordre d'une région est un choix
  });
  it('un ordre annulé reste un choix, mais pas une attaque', () => {
    const g = bench({ [home]: 0, [x]: 1, [y]: 2 }, [[{ k: 'annule', p: 0, from: home, to: x, why: 'vide', patch: [] }]]); expect(duel(g, 0, 1)).toMatchObject({ opp: 1, pick: 1, hits: 0 });
  });
  it('ne prête pas au joueur ce que l’IA a joué pour lui', () => {
    const own = { [home]: 0, [x]: 1, [y]: 2 }, turn = [[hit(home, x, 0, 1)]];
    expect(bench(own, turn, undefined, [null, 99, 99]).duels).toEqual([]); expect(bench(own, turn, undefined, [1, 99, 99]).duels).toEqual([]); expect(bench(own, turn, undefined, undefined, [[1, 0]]).duels).toEqual([]);
  });
  it('un joueur déguisé n’est pas une cible choisie', () => { const g = bench({ [home]: 0, [x]: 1, [y]: 2 }, [[hit(home, x, 0, 1)]], ['aucun', 'changelins', 'aucun']); expect(duel(g, 0, 1)).toMatchObject({ opp: 0, hits: 1 }); });
  it('repère les ripostes, les frontières et les tours de guerre', () => {
    const g = bench({ [home]: 0, [x]: 1 }, [[hit(home, x, 0, 1)], [hit(x, home, 1, 0)], [], []]);
    expect(duel(g, 1, 0)).toMatchObject({ due: 1, back: 1, first: 2 }); expect(duel(g, 0, 1)).toMatchObject({ due: 1, back: 0, first: 1 }); expect(g.near).toEqual([{ a: 0, b: 1, turns: 4, war: 2 }]);
  });
});

const game = (k: number, duels: Partial<Duel>[] | null, extra: Partial<ClanGame> = {}): ClanGame => ({ id: k, ended: k, mode: 'conquete', map: 'japon', turns: 10, players: 3, bots: 0, near: [{ a: 0, b: 1, turns: 8, war: 6 }],
  seats: [{ m: 0, seat: 0, rank: 1, won: true, quit: false, faction: 'horde' as FactionId }, { m: 1, seat: 1, rank: 2, won: false, quit: false, faction: 'aucun' }, { m: 2, seat: 2, rank: 2, won: false, quit: true, faction: 'aucun' }],
  duels: duels && duels.map((d) => ({ a: 0, b: 1, hits: 5, won: 2, sent: 9, kill: 4, lost: 3, opp: 5, pick: 4, exp: 2, due: 0, back: 0, first: 2, ...d })), ...extra });

describe('statistiques de clan', () => {
  it('scores, face à face et abandon', () => {
    const r = reportOf(4, [game(1, null), game(2, null)]); expect(r.scores.map((s) => s.m)).toEqual([0, 1, 2, 3]);
    expect(r.scores[0]).toMatchObject({ games: 2, wins: 2, ahead: 4, behind: 0, avgRank: 1 }); expect(r.scores[1]).toMatchObject({ ahead: 2, behind: 2 }); expect(r.scores[2].avgRank).toBeNull(); expect(r.scores[3].games).toBe(0);
    expect(r.maps[0]).toMatchObject({ k: 'japon', games: 2, best: [0], bestWins: 2 }); expect(r.filmed).toBe(0);
  });
  it('n’accuse personne sur trop peu de parties', () => {
    const of = (n: number) => reportOf(3, Array.from({ length: n }, (_, k) => game(k, [{}]))).relations.find((x) => x.a === 0 && x.b === 1)!;
    expect(of(1).bond).toBe('attente'); expect(of(3).ab).toMatchObject({ index: 2, solid: false }); expect(of(3).bond).not.toBe('obsession'); expect(of(5)).toMatchObject({ bond: 'obsession', by: 0 });
  });
  it('un indice qui change de sens d’une partie à l’autre ne donne pas de surnom', () => {
    const r = reportOf(3, [{ pick: 5, opp: 5, exp: 1 }, { pick: 0, opp: 5, exp: 2 }, { pick: 0, opp: 5, exp: 2 }, { pick: 5, opp: 5, exp: 1 }, { pick: 0, opp: 5, exp: 1.5 }].map((d, k) => game(k, [{ ...d, first: 6 }]))).relations.find((x) => x.a === 0 && x.b === 1)!;
    expect(r.ab.index).toBeGreaterThan(1.25); expect(r.ab.low).toBeLessThan(1); expect(r.bond).toBe('ordinaire');
  });
  it('ne garde que les membres, avec leurs numéros', () => {
    const d = { factions: [], from: 1, duels: [{ a: 0, b: 2 }, { a: 1, b: 2 }] as Duel[], near: [{ a: 0, b: 2, turns: 1, war: 0 }] };
    expect(between(d, [3, undefined, 1])).toEqual({ duels: [{ a: 3, b: 1 }], near: [{ a: 3, b: 1, turns: 1, war: 0 }] }); expect(between({ ...d, from: null }, [0, 1, 2]).duels).toBeNull();
  });
  it('filtre', () => { const g = game(1000, null, { bots: 1 }); expect(keep(g, NO_FILTER, 1000)).toBe(true); expect(keep(g, { ...NO_FILTER, bots: 'sans' }, 1000)).toBe(false); expect(keep(g, { ...NO_FILTER, days: 7 }, 9e9)).toBe(false); expect(keep(g, { ...NO_FILTER, map: 'taiwan' }, 1000)).toBe(false); });
});

describe('records et anecdotes', () => {
  const kind = (g: { feats?: Feat[] }, k: string, a?: number) => g.feats!.find((f) => f[0] === k && (a === undefined || f[1] === a));
  it('relève combats, mêlées, paix et guerres, sans créditer l’IA', () => {
    const own = { [home]: 0, [x]: 1, [y]: 2 }, g = bench(own, [[hit(x, home, 1, 0), hit(y, home, 2, 0)], [], [], [], []]);
    expect(kind(g, 'melee')).toEqual(['melee', 0, NOBODY, 1, -1, 2, 0]); expect(kind(g, 'saignee', 0)![5]).toBe(2); expect(kind(g, 'mur', 1)).toEqual(['mur', 1, 0, 1, home, 2, 9]); expect(g.feats!.find((q) => q[0] === 'paix' && q[1] === 0 && q[2] === 1)).toEqual(['paix', 0, 1, 5, -1, 4, 0]);
    const ai = bench(own, [[hit(x, home, 1, 0)]], undefined, [99, null, 99]); expect(kind(ai, 'mur')).toBeUndefined(); expect(kind(ai, 'armee', 1)).toBeUndefined();
  });
  it('sur de vraies parties, chaque record se retrouve dans le replay', () => {
    for (const seed of [1, 2, 3]) {
      const g = play(seed), feats = duelsOf(g.film, g.factions, ALL).feats!, moves = unpack(g.film).flatMap((ev, k) => ev.flatMap((e) => (e.k === 'move' && e.def >= 0 && e.def !== e.p ? [{ ...e, turn: k + g.film.from }] : []))), top = (k: string) => feats.filter((f) => f[0] === k).sort((p, q) => q[5] - p[5])[0];
      const b = top('bataille'); expect(b[5]).toBe(Math.max(...moves.map((e) => e.lostA! + e.lostD!))); expect(moves.some((e) => e.turn === b[3] && e.to === b[4] && e.p === b[1] && e.def === b[2] && e.n === b[6])).toBe(true);
      expect(top('assaut')[5]).toBe(Math.max(...moves.filter((e) => e.result === 'conquete').map((e) => e.n!)));
      let max = 0; const n = g.film.armies.slice(); for (const e of unpack(g.film).flat()) for (const [t, o, v] of e.patch) { n[t] = v!; if (o >= 0) max = Math.max(max, v!); } expect(top('armee')[5]).toBe(max);
    }
  });
  it('écarte les faits d’un joueur hors du clan, garde ceux contre une IA', () => {
    const f: Feat[] = [['bataille', 0, 1, 3, 4, 50, 9], ['bataille', 0, 2, 3, 4, 20, 9], ['bataille', 2, ROBOT, 3, 4, 30, 9]]; expect(featsAmong(f, [5, undefined, 6])).toEqual([['bataille', 6, ROBOT, 3, 4, 30, 9]]);
  });
  it('à égalité, le premier garde le record ; un abandon n’est pas une victoire éclair', () => {
    const f = (v: number): Feat[] => [['bataille', 0, 1, 2, 0, v, 9]], g = [game(3, [], { feats: f(40) }), game(2, [], { feats: f(40) }), game(1, [], { feats: f(10) })], r = recordsOf(g, ['A', 'B', 'C']);
    expect(r.find((q) => q.kind === 'bataille')).toMatchObject({ value: 40, game: { id: 2 }, people: [0, 1], turn: 2 }); expect(r.some((q) => q.kind === 'eclair')).toBe(false); expect(r.find((q) => q.kind === 'marathon')!.game.id).toBe(1);
  });
  it('se tait sur trop peu de parties, puis raconte sans se répéter', () => {
    const of = (n: number) => anecdotesOf(reportOf(3, Array.from({ length: n }, (_, k) => game(k, [{}]))), ['A', 'B', 'C']); expect(of(2)).toEqual([]);
    const l = of(8); expect(l.length).toBeGreaterThan(1); expect(new Set(l.map((q) => q.kind)).size).toBe(l.length); expect(l.some((q) => q.kind === 'cible' && q.text.includes('32 fois sur 40'))).toBe(true);
  });
});
