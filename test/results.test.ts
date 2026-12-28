import { describe, expect, it } from 'vitest';
import { createGame, resolveTurn } from '../src/engine/engine';
import { cleanName } from '../src/engine/protocol';
import { addTally, countIn, frameOf, newTally, losersFirst, isTestName, rankPlayers, ranks, statsOf, type ResultRow } from '../src/engine/results';

const row = (r: Partial<ResultRow>): ResultRow => ({ ended: 0, humans: 2, players: 4, mode: 'collines', turns: 10, rank: 2, won: false, quit: false, conquests: 0, destroyed: 0, lost: 0, chests: 0, ...r });

describe('résultats', () => {
  it('classe le vainqueur, les survivants, puis les éliminés', () => {
    const s = createGame(4, 1); s.owner.fill(-1); s.owner[0] = 0; s.owner[1] = 1; s.owner[2] = 1; s.owner[3] = 2; s.winner = 2;
    s.players[3] = { ...s.players[3], alive: false, out: 5 };
    expect(ranks(s)).toEqual([3, 2, 1, 4]);
    s.players[0] = { ...s.players[0], alive: false, out: 5 }; s.owner[0] = -1;
    expect(ranks(s)).toEqual([3, 2, 1, 3]);
  });
  it('désigne le perdant : premier sorti, sinon plus petit score', () => {
    const s = createGame(4, 1); s.owner.fill(-1); s.owner[0] = 0; s.owner[1] = 1; s.owner[2] = 1; s.owner[3] = 2; s.owner[4] = 2; s.owner[5] = 2; s.winner = 2;
    const all = [0, 1, 2, 3], stay = [null, null, null, null];
    s.players[3] = { ...s.players[3], alive: false, out: 5 };
    expect(losersFirst(s, all, stay)).toEqual([3, 0, 1, 2]);
    expect(losersFirst(s, all, [null, 4, null, null])).toEqual([1, 3, 0, 2]); // parti au tour 4, avant l'élimination du tour 5
    expect(losersFirst(s, all, [5.2, 5.1, null, null])).toEqual([3, 1, 0, 2]); // même tour : l'éliminé, puis les départs dans l'ordre
    expect(losersFirst(s, [0, 1, 2], stay)).toEqual([0, 1, 2]);
    s.players[0] = { ...s.players[0], alive: false, out: 5 }; s.owner[0] = -1;
    expect(losersFirst(s, all, stay, (p, turn) => (turn === 5 && p === 0 ? 2 : 3))).toEqual([0, 3, 1, 2]); // éliminés ensemble : le plus petit d'abord
  });
  it('compte les pertes des deux camps', () => {
    const t = newTally(2);
    addTally(t, [{ k: 'move', p: 0, from: 0, to: 1, n: 10, result: 'conquete', def: 1, lostA: 4, lostD: 5 }, { k: 'move', p: 1, from: 2, to: 3, n: 3, result: 'echec', def: -1, lostA: 2, lostD: 1 }, { k: 'coffre', p: 1, hill: 3, type: 'bombe' }]);
    expect(t).toEqual([{ conquests: 1, destroyed: 5, lost: 4, chests: 0 }, { conquests: 0, destroyed: 5, lost: 7, chests: 1 }]);
  });
  it('résume un tour en un caractère par territoire', () => {
    const s = createGame(3, 4), f = frameOf(resolveTurn(s, [null, null, null]).state);
    expect(f).toHaveLength(s.owner.length); expect(countIn(f, 2)).toBe(s.owner.filter((o) => o === 2).length);
  });
  it('calcule séries, place moyenne et abandons', () => {
    const s = statsOf([row({ won: true, rank: 1 }), row({ won: true, rank: 1, turns: 7 }), row({ quit: true, rank: 4 }), row({ won: true, rank: 1, players: 2 }), row({ rank: 3 })]);
    expect([s.games, s.wins, s.best, s.streak, s.quits, s.avgRank, s.fastest]).toEqual([5, 3, 2, 0, 1, 1.5, 7]);
    expect(s.sizes).toEqual({ 4: { games: 4, wins: 2 }, 2: { games: 1, wins: 1 } });
  });
  it('nettoie un pseudo de façon stable', () => { for (const n of ['  Jean   Luc ', 'a'.repeat(19) + ' b', '<b>É</b>']) expect(cleanName(cleanName(n))).toBe(cleanName(n)); });
});

describe('classement', () => {
  it('victoires, puis défaites, puis ceux qui n’ont pas joué ; même rang à égalité', () => {
    const r = rankPlayers([{ name: 'Zoé', games: 0, wins: 0 }, { name: 'Bob', games: 5, wins: 2 }, { name: 'Ana', games: 9, wins: 4, me: true }, { name: 'Cy', games: 3, wins: 2 }, { name: 'Al', games: 5, wins: 2 }, { name: 'Eve', games: 1, wins: 0 }]);
    expect(r.map((x) => [x.rank, x.name, x.wins, x.losses])).toEqual([[1, 'Ana', 4, 5], [2, 'Cy', 2, 1], [3, 'Al', 2, 3], [3, 'Bob', 2, 3], [5, 'Eve', 0, 1], [null, 'Zoé', 0, 0]]);
    expect(r[0].me).toBe(true);
  });
  it('écarte les comptes d’essai sans toucher aux vrais noms', () => { expect(['Test auto', 'test', 'TEST2', 'Essai 1'].every(isTestName)).toBe(true); expect(['Testard', 'Tess', 'Contest', 'ben'].some(isTestName)).toBe(false); });
});
