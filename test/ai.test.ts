import { describe, expect, it } from 'vitest';
import { cardArmies, FACTIONS, MAPS, UNKNOWN, createGame, flightPath, nextRandom, resolveTurn, sanitize, viewFor, type Orders } from '../src/engine/engine';
import { Minds } from '../src/ai/minds';
import { follow, newMemory } from '../src/ai/memory';
import { GENES } from '../src/ai/bot';
import { registerRaces, race } from '../tools/races';

registerRaces();
const none: Orders = { cards: [], deploy: [], moves: [] };
const seeded = (n: number) => { const r = { rng: n }; return () => nextRandom(r); };

describe('IA qui réfléchit', () => {
  it('ne donne que des ordres légaux et dépense tous ses renforts', () => {
    let s = createGame(4, 5, { mode: 'conquete', creep: true }); const m = new Minds(), rand = seeded(1);
    for (let k = 0; k < 5; k++) {
      const o = s.players.map((_, p) => m.orders(viewFor(s, p), rand));
      o.forEach((x, p) => { const v = viewFor(s, p), sorted = (y: Orders) => ({ ...y, cards: y.cards.slice().sort((a, b) => a.id - b.id) }); // les cartes payantes passent en dernier
        expect(sorted(sanitize(s, p, x))).toEqual(sorted(x)); expect(x.deploy.reduce((a, d) => a + d.n, 0)).toBe(x.cards.reduce((a, c) => a + cardArmies(s.settings, v.cards.find((k) => k.id === c.id)!.type), v.income)); });
      s = resolveTurn(s, o, false).state;
    }
  });
  it('ses mondes imaginés respectent toujours ce qu’elle voit', () => {
    let s = createGame(4, 9, { mode: 'conquete', creep: true }); const v0 = viewFor(s, 0), m = newMemory(v0), minds = new Minds(), rand = seeded(2);
    for (let k = 0; k < 6; k++) {
      const v = viewFor(s, 0);
      for (const w of follow(m, v, GENES, 6, rand)) v.owner.forEach((o, t) => { if (o === UNKNOWN) expect(w.owner[t]).not.toBe(0); else expect([w.owner[t], w.armies[t]]).toEqual([o, v.armies[t]]); });
      const o = s.players.map((_, p) => minds.orders(viewFor(s, p), rand)); m.orders = o[0]; s = resolveTurn(s, o, false).state;
    }
  });
  it('ne remplit que sa propre mission, sans deviner celle des autres', () => {
    let s = createGame(3, 6, { mapId: 'tremac', mode: 'mission' }); const rand = seeded(4), m = new Minds();
    for (const w of follow(newMemory(viewFor(s, 0)), viewFor(s, 0), GENES, 4, rand)) expect(w.players.map((p) => p.mission)).toEqual([s.players[0].mission, undefined, undefined]);
    for (let k = 0; k < 40 && s.winner === null; k++) s = resolveTurn(s, s.players.map((_, p) => m.orders(viewFor(s, p), rand, false)), false).state;
    expect(s.winBy).toBe('mission');
  });
  it('reprend sans souvenir en cours de partie, et repart de zéro pour une revanche', () => {
    let s = createGame(3, 3, { mapId: 'japon' }); const rand = seeded(3), m = new Minds();
    for (let k = 0; k < 4; k++) s = resolveTurn(s, s.players.map((_, p) => m.orders(viewFor(s, p), rand)), false).state;
    expect(new Minds().orders(viewFor(s, 1), rand).moves.length).toBeGreaterThan(0);
    expect(m.orders(viewFor(createGame(3, 4, { mapId: 'tremac' }), 1), rand).moves.length).toBeGreaterThan(0);
  });
});

describe('pouvoirs de race en simulation', () => {
  const map = MAPS.bretagne, at = (id: string) => map.territories.findIndex((t) => t.id === id);
  const board = (f: string, p: Record<string, [number, number]>) => {
    const s = createGame(2, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete' }, [race(f), 'aucun']); s.cycle = [0, 1]; s.owner.fill(-1); s.armies.fill(2);
    for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const go = (s: ReturnType<typeof board>, a: Partial<Orders>, b: Partial<Orders> = {}) => resolveTurn(s, [sanitize(s, 0, { ...none, ...a }), sanitize(s, 1, { ...none, ...b })]).state;
  const mv = (from: string, to: string, n: number) => ({ from: at(from), to: at(to), n });
  it('la Nuée gagne ses conquêtes du tour précédent et ignore les zones', () => {
    const r = go(board('nuee', { rennes: [0, 9], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', 4), mv('rennes', 'fougeres', 4)] });
    expect(viewFor(r, 0).income).toBe(5 + 2 * FACTIONS[race('nuee')].perGain!); expect(viewFor(go(r, {}), 0).income).toBe(5);
  });
  it('les Aériens survolent leurs régions et laissent une armée', () => {
    const s = board('aeriens', { vitre: [0, 6], rennes: [0, 1], bain: [0, 1], brest: [1, 5] }); expect(map.territories[at('vitre')].adj.includes(at('bain')) || flightPath(map, s.owner, 0, at('vitre'), at('bain'))).toBe(true);
    const far = map.territories.findIndex((t, i) => i !== at('rennes') && !map.territories[at('vitre')].adj.includes(i) && map.territories[at('rennes')].adj.includes(i)); s.owner[far] = 0; s.armies[far] = 1;
    const r = go(s, { moves: [{ from: at('vitre'), to: far, n: 6 }] }); expect([r.armies[at('vitre')], r.armies[far]]).toEqual([1, 6]);
    s.owner[at('rennes')] = 1; for (const a of map.territories[at('vitre')].adj) if (a !== far) s.owner[a] = 1; expect(sanitize(s, 0, { ...none, moves: [{ from: at('vitre'), to: far, n: 3 }] }).moves).toEqual([]);
  });
  it('les Nains défendent mieux seulement s’ils n’ont pas bougé', () => {
    const p = { rennes: [0, 20], vitre: [1, 30], brest: [1, 5] } as Record<string, [number, number]>;
    const still = go(board('nains', p), {}, { moves: [mv('vitre', 'rennes', 20)] }), moved = go(board('nains', p), { moves: [mv('rennes', 'fougeres', 1)] }, { moves: [mv('vitre', 'rennes', 20)] });
    expect(still.armies[at('vitre')]).toBe(14); expect(moved.armies[at('vitre')]).toBe(30 - 13);
  });
});
