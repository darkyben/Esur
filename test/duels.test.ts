import { describe, expect, it } from 'vitest';
import { GENES, botOrders } from '../src/ai/bot';
import { MAPS, createGame, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState } from '../src/engine/engine';
import { duelsOf, type Duel } from '../src/engine/duels';
import { NO_FILTER, between, keep, reportOf, type ClanGame } from '../src/engine/clanstats';
import { packTurn, startOf, type Packed } from '../src/engine/film';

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
  seats: [{ m: 0, seat: 0, rank: 1, won: true, quit: false, faction: 'orcs' as FactionId }, { m: 1, seat: 1, rank: 2, won: false, quit: false, faction: 'aucun' }, { m: 2, seat: 2, rank: 2, won: false, quit: true, faction: 'aucun' }],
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
