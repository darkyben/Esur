import { describe, expect, it } from 'vitest';
import { CARD_TYPES, CREEP_ARMIES, MAPS, NEUTRAL, OFFERED, UNKNOWN, PLAYABLE, DEFAULTS, FACTIONS, chooseFaction, createGame, distances, fight, incomeOf, nextRandom, offered, resolveTurn, sanitize, SIMON, sitesOf, viewFor, type GameState, type Orders, type SeenEvent, type Settings } from '../src/engine/engine';
import { botOrders, chooseMissing, GENES } from '../src/ai/bot';
import { playGame } from '../src/ai/play';

const map = MAPS.bretagne, at = (id: string) => map.territories.findIndex((t) => t.id === id);
const none: Orders = { cards: [], deploy: [], moves: [] };
/** Partie à deux joueurs sur un plateau vidé, puis garni à la main. */
function board(p: Record<string, [number, number]>, opts: Partial<Settings> = {}, factions?: any): GameState {
  const s = createGame(2, 1, { mapId: 'bretagne', order: 'cyclique', guard: true, ...opts }, factions); s.cycle = [0, 1];
  s.owner.fill(NEUTRAL); s.armies = map.territories.map(() => 2);
  for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; }
  return s;
}
const run = (s: GameState, a: Partial<Orders>, b: Partial<Orders> = {}) => resolveTurn(s, [sanitize(s, 0, { ...none, ...a }), sanitize(s, 1, { ...none, ...b })]);
const mv = (from: string, to: string, n: number) => ({ from: at(from), to: at(to), n });
const give = (s: GameState, type: any) => { s.players[0].cards.push({ id: 90, type, from: 'coffre', turn: 1 }); return s; };

describe('combat de war.app', () => {
  it('reproduit les exemples du wiki', () => {
    expect(fight(10, 5, 0.6, 0.7)).toEqual({ lostA: 4, lostD: 5, captured: true });
    expect(fight(10, 10, 0.6, 0.7)).toEqual({ lostA: 7, lostD: 6, captured: false });
  });
  it('laisse un défenseur après une destruction mutuelle', () => expect(fight(1, 1, 0.6, 0.7, true)).toEqual({ lostA: 1, lostD: 0, captured: false }));
  it('sans garde, les renforts posés peuvent tous repartir le même tour', () => {
    const s = board({ rennes: [0, 5], brest: [1, 5] }, { guard: false });
    const r = run(s, { deploy: [{ t: at('rennes'), n: 1 }], moves: [mv('rennes', 'vitre', 3), mv('rennes', 'fougeres', 3)] }).state;
    expect([r.armies[at('rennes')], r.owner[at('rennes')], r.owner[at('fougeres')]]).toEqual([0, 0, 0]);
    const z = run(r, {}, {}).state; expect(z.owner[at('rennes')]).toBe(0);
  });
  it('un territoire vide se prend sans perte', () => expect(fight(1, 0, 0.6, 0.7)).toEqual({ lostA: 0, lostD: 0, captured: true }));
  it('une prise déplace les survivants, un échec les laisse chez eux', () => {
    let r = run(board({ rennes: [0, 11], brest: [1, 5], vitre: [NEUTRAL, 5] }), { moves: [mv('rennes', 'vitre', 10)] }).state;
    expect([r.owner[at('vitre')], r.armies[at('vitre')], r.armies[at('rennes')]]).toEqual([0, 6, 1]);
    r = run(board({ rennes: [0, 11], brest: [1, 5], vitre: [NEUTRAL, 10] }), { moves: [mv('rennes', 'vitre', 10)] }).state;
    expect([r.owner[at('vitre')], r.armies[at('vitre')], r.armies[at('rennes')]]).toEqual([NEUTRAL, 4, 4]);
  });
});
describe('résolution', () => {
  it('garde toujours une armée et ne déplace une armée qu’une fois', () => {
    const r = run(board({ rennes: [0, 6], vitre: [0, 1], bain: [NEUTRAL, 2], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', 99), mv('vitre', 'bain', 5)] }).state;
    expect([r.armies[at('rennes')], r.armies[at('vitre')], r.owner[at('bain')]]).toEqual([1, 5, NEUTRAL]); // seule l'armée restée à Vitré attaque, et tombe;
  });
  it('alterne les ordres des joueurs : le premier ordre de chacun passe avant le second', () => {
    const s = board({ rennes: [0, 5], vitre: [1, 5], bain: [NEUTRAL, 2], fougeres: [NEUTRAL, 2] });
    const r = run(s, { moves: [mv('rennes', 'fougeres', 1), mv('rennes', 'bain', 3)] }, { moves: [mv('vitre', 'bain', 4)] });
    expect(r.all.filter((e) => e.k === 'move').map((e) => e.p)).toEqual([0, 1, 0]);
  });
  it('annule l’ordre d’un territoire perdu', () => {
    const r = run(board({ rennes: [0, 30], vitre: [1, 5], brest: [1, 3], bain: [NEUTRAL, 2] }), { moves: [mv('rennes', 'vitre', 29)] }, { moves: [mv('vitre', 'bain', 4)] });
    expect(r.all.some((e) => e.k === 'annule' && e.why === 'perdu')).toBe(true);
  });
  it('donne le bonus d’une zone complète', () => {
    const s = board({ rennes: [0, 1], vitre: [0, 1], fougeres: [0, 1], brest: [1, 5] });
    expect(incomeOf(s, 0)).toBe(5 + map.regions.find((r) => r.id === 'rennes')!.value);
  });
  it('un fragment par tour avec conquête, quatre fragments font une carte', () => {
    const s = board({ rennes: [0, 20], brest: [1, 5] }); s.players[0].pieces = 3;
    const p = run(s, { moves: [mv('rennes', 'vitre', 5), mv('rennes', 'bain', 5)] }).state.players[0];
    expect([p.pieces, p.cards.map((c) => c.type)]).toEqual([0, ['renfort']]);
  });
});
describe('collines', () => {
  it('chaque colline tenue coûte deux renforts et ne donne aucun coffre ; les trois donnent la victoire', () => {
    const s = board({ arree: [0, 3], guerledan: [0, 3], broceliande: [1, 3] });
    expect([viewFor(s, 0).income, viewFor(s, 1).income]).toEqual([1, 3]);
    let r = run(s, { deploy: [{ t: at('arree'), n: 5 }] }); expect(r.state.armies[at('arree')]).toBe(3); // 5 dépasse le renfort restant
    expect(r.state.players.map((p) => p.cards.length)).toEqual([0, 0]); expect(r.state.winner).toBeNull();
    r = run(board({ arree: [0, 3], guerledan: [0, 3], broceliande: [0, 3], brest: [1, 5] }), {}); expect([r.state.winner, r.state.winBy]).toEqual([0, 'collines']);
  });
  it('ne coûtent rien en mode conquête', () => expect(viewFor(board({ arree: [0, 3], brest: [1, 5] }, { mode: 'conquete' }), 0).income).toBe(5));
  it('n’existent pas en mode conquête', () => expect(run(board({ arree: [0, 3], guerledan: [0, 3], broceliande: [0, 3], brest: [1, 5] }, { mode: 'conquete' }), {}).state.winner).toBeNull());
});
describe('mission secrète', () => {
  const goals = [['arree', 'vitre', 'brest', 'rennes'], ['guerledan', 'bain', 'fougeres', 'broceliande']].map((m) => m.map(at));
  const duel = (p: Record<string, [number, number]>) => { const s = board(p, { mode: 'mission' }); s.players.forEach((x, i) => { x.mission = goals[i]; }); return s; };
  it('donne à chacun quatre territoires éparpillés, à lui seul, hors des départs et des creeps', () => {
    for (const mapId of OFFERED) for (const count of [2, 5]) for (let seed = 1; seed < 6; seed++) {
      const s = createGame(count, seed, { mapId, mode: 'mission', creep: true }), D = distances(MAPS[mapId]), all = s.players.flatMap((p) => p.mission!);
      expect(all).toHaveLength(4 * count); expect(new Set(all).size).toBe(all.length);
      for (const t of all) expect([s.owner[t], s.creeps!.includes(t)]).toEqual([NEUTRAL, false]);
      for (const p of s.players) for (const a of p.mission!) for (const b of p.mission!) if (a !== b) expect(D[a][b]).toBeGreaterThanOrEqual(4);
    }
    expect(createGame(4, 1, { mode: 'conquete' }).players[0].mission).toBeUndefined();
  });
  it('les quatre tenus en fin de tour donnent la victoire, trois ne suffisent pas', () => {
    expect(run(duel({ arree: [0, 3], vitre: [0, 3], brest: [0, 3], bain: [1, 5] }), {}).state.winner).toBeNull();
    const r = run(duel({ arree: [0, 3], vitre: [0, 3], brest: [0, 3], rennes: [0, 3], bain: [1, 5] }), {}); expect([r.state.winner, r.state.winBy]).toEqual([0, 'mission']);
    expect(r.seen[1].at(-1)).toMatchObject({ k: 'victoire', p: 0, by: 'mission' });
  });
  it('tenir la mission d’un autre ne donne rien, et l’élimination gagne toujours', () => {
    expect(run(duel({ guerledan: [0, 3], bain: [0, 3], fougeres: [0, 3], broceliande: [0, 3], brest: [1, 5] }), {}).state.winner).toBeNull();
    expect(run(duel({ guerledan: [0, 3] }), {}).state.winBy).toBe('elimination');
  });
  it('deux missions remplies au même tour : le plus de territoires, puis le plus d’armées', () => {
    const both = { arree: [0, 3], vitre: [0, 3], brest: [0, 3], rennes: [0, 3], guerledan: [1, 3], bain: [1, 3], fougeres: [1, 3], broceliande: [1, 4] } as Record<string, [number, number]>;
    expect(run(duel(both), {}).state.winner).toBe(1);
    const other = map.territories.findIndex((_, t) => !goals.flat().includes(t)), s = duel(both); s.owner[other] = 0; expect(run(s, {}).state.winner).toBe(0);
  });
  it('reste inconnue des autres jusqu’à la fin de la partie', () => {
    let s = createGame(4, 3, { mode: 'mission', creep: true }); const rand = () => 0.5;
    for (let k = 0; k < 3; k++) {
      s.players.forEach((p, i) => { const v = viewFor(s, i); expect(v.mission).toEqual(p.mission); expect(v.missions).toBeUndefined(); s.players.forEach((q, j) => { if (j !== i) expect(JSON.stringify(v)).not.toContain(JSON.stringify(q.mission)); }); });
      const r = resolveTurn(s, s.players.map((_, p) => botOrders(viewFor(s, p), GENES, rand))); expect(JSON.stringify(r.seen)).not.toContain('mission'); s = r.state;
    }
    const end = run(duel({ arree: [0, 3], vitre: [0, 3], brest: [0, 3], rennes: [0, 3], bain: [1, 5] }), {}).state; expect(viewFor(end, 1).missions).toEqual(goals);
  });
});
describe('creeps', () => {
  const base = () => { const s = board({ rennes: [0, 12], brest: [1, 5] }, { creep: true, mode: 'conquete' }); s.creeps = [at('vitre')]; s.players.forEach((p) => { p.chests = s.creeps; }); s.armies[at('vitre')] = CREEP_ARMIES; return s; };
  it('la conquête donne un coffre, une seule fois', () => {
    const r = run(base(), { moves: [mv('rennes', 'vitre', 9)] });
    expect(r.state.owner[at('vitre')]).toBe(0); expect(r.state.players[0].cards.map((c) => c.from)).toEqual(['coffre']); expect(r.state.creeps).toEqual([]);
    expect(run(r.state, {}).state.players[0].cards.length).toBe(1);
  });
  it('une attaque ratée ne donne rien', () => { const r = run(base(), { moves: [mv('rennes', 'vitre', 5)] }); expect(r.state.players[0].cards).toEqual([]); expect(r.state.creeps).toEqual([at('vitre')]); });
  it('chacun connaît la place des coffres, et n’apprend une prise qu’en voyant la région', () => {
    const s = base(), both = [at('vitre')]; for (const p of [0, 1]) expect(viewFor(s, p).creeps).toEqual(both);
    const r = run(s, { moves: [mv('rennes', 'vitre', 9)] }), quiet = run(s, {});
    expect(viewFor(r.state, 0).creeps).toEqual([]); // celui qui le prend le sait
    expect(viewFor(r.state, 1)).toEqual(viewFor(quiet.state, 1)); expect(r.seen[1]).toEqual(quiet.seen[1]); // l'autre ne reçoit rien, pas même un indice
    const later = run(r.state, {}).state; expect(viewFor(later, 1).creeps).toEqual(both);
    later.players[1].cards = [{ id: 1, type: 'eclaireur', from: 'coffre', turn: 1 }]; later.owner[at('brest')] = NEUTRAL; later.owner[at('fougeres')] = 1; later.armies[at('fougeres')] = 5;
    expect(viewFor(later, 1).creeps).toEqual([]); // la région redevient visible
    const light = run({ ...base(), settings: { ...base().settings, fog: 'leger' } }, { moves: [mv('rennes', 'vitre', 9)] }).state; expect(viewFor(light, 1).creeps).toEqual([]);
  });
  it('un coffre vu disparu ne revient pas quand la région retombe dans le brouillard', () => {
    // Le joueur 1 prend Fougères, voit que le coffre de Vitré n'est plus là, puis reperd Fougères dans le même tour.
    let s = run(base(), { moves: [mv('rennes', 'vitre', 9)] }).state; s.owner[at('saintmalo')] = 1; s.armies[at('saintmalo')] = 6; s.armies[at('vitre')] = 30; s.armies[at('rennes')] = 5;
    expect(viewFor(s, 1).creeps).toEqual([at('vitre')]);
    const r = run(s, { moves: [mv('rennes', 'vitre', 1), mv('vitre', 'fougeres', 29)] }, { moves: [mv('saintmalo', 'fougeres', 5)] }); s = r.state;
    expect(r.seen[1].filter((e) => e.k === 'move' && e.result === 'conquete')).toHaveLength(2);
    expect(viewFor(s, 1).owner[at('vitre')]).toBe(UNKNOWN); expect(viewFor(s, 1).creeps).toEqual([]);
  });
  it('sur des parties entières, chaque coffre connu est vrai ou caché, et le même avec ou sans journal', () => {
    for (let seed = 1; seed < 9; seed++) {
      let s = createGame(4, seed, { creep: true, mode: 'conquete' }), known = s.players.map(() => s.creeps!.slice());
      for (let k = 0; k < 14 && s.winner === null; k++) {
        const o = s.players.map((_, p) => sanitize(s, p, botOrders(viewFor(s, p), GENES, Math.random))), full = resolveTurn(s, o), next = full.state; expect(resolveTurn(s, o, false).state).toEqual(next); s = next;
        for (const e of full.all) if (e.k === 'tresor') known.forEach((l, p) => (known[p] = [...l, ...e.ts])); // des coffres nouveaux, annoncés à tous
        s.players.forEach((pl, p) => { const v = viewFor(s, p); if (!pl.alive) return; for (const t of v.creeps!) { expect(known[p]).toContain(t); if (v.owner[t] !== UNKNOWN) expect(s.creeps).toContain(t); } for (const t of s.creeps!) expect(v.creeps).toContain(t); known[p] = v.creeps!; });
      }
    }
  });
  it('placés loin des départs et des collines, sur toutes les cartes', () => {
    for (const mapId of OFFERED) for (let seed = 1; seed < 6; seed++) {
      const s = createGame(4, seed, { mapId, creep: true }), T = MAPS[mapId].territories;
      expect(s.creeps!.length).toBe(Math.round(T.length * 0.08));
      for (const t of s.creeps!) { expect([s.owner[t], s.armies[t], T[t].hill]).toEqual([NEUTRAL, CREEP_ARMIES, false]); expect(T[t].adj.some((a) => s.owner[a] >= 0)).toBe(false); }
    }
  });
});
describe('brouillard', () => {
  const pos = { quimper: [0, 5], rennes: [1, 9], broceliande: [1, 7] } as Record<string, [number, number]>;
  it('normal : le lointain est inconnu, sauf le propriétaire des collines', () => {
    const v = viewFor(board(pos), 0);
    expect([v.owner[at('rennes')], v.armies[at('rennes')]]).toEqual([UNKNOWN, null]); expect([v.owner[at('broceliande')], v.armies[at('broceliande')]]).toEqual([1, null]); expect(v.armies[at('crozon')]).toBe(2);
  });
  it('léger : les couleurs sans les effectifs ; aucun : tout', () => {
    const l = viewFor(board(pos, { fog: 'leger' }), 0), a = viewFor(board(pos, { fog: 'aucun' }), 0);
    expect([l.owner[at('rennes')], l.armies[at('rennes')]]).toEqual([1, null]); expect(a.armies[at('rennes')]).toBe(9);
  });
  it('le journal ne trahit rien de ce qui est caché', () => {
    const s = board(pos); const r = resolveTurn(s, [none, sanitize(s, 1, { ...none, deploy: [{ t: at('rennes'), n: 5 }], moves: [mv('rennes', 'vitre', 8)] })]);
    expect(r.seen[0].filter((e) => 'p' in e && e.p === 1)).toEqual([]);
  });
  it('toute action qui touche une région vue se voit en entier, sans dévoiler l’autre bout sur la carte', () => {
    // On cherche sur la carte : a (à moi), b (adversaire, vu), c (voisin de b, hors de vue).
    const T = map.territories, id = (t: number) => T[t].id, a = at('crozon');
    const [b, c] = T[a].adj.flatMap((x) => T[x].adj.filter((y) => y !== a && !T[a].adj.includes(y) && !T[y].hill).map((y) => [x, y]))[0];
    const seen = (from: number, to: number, mine: number) => {
      const s = board({ [id(a)]: [0, 3], [id(b)]: [1, 9], [id(c)]: [mine, 9] }); expect(viewFor(s, 0).owner[c]).toBe(UNKNOWN);
      const r = run(s, {}, { moves: [mv(id(from), id(to), 5)] }); expect(viewFor(r.state, 0).owner[c]).toBe(UNKNOWN);
      for (const e of r.seen[0]) for (const [t] of e.patch) expect(t).not.toBe(c);
      return r.seen[0].filter((e) => e.k === 'move');
    };
    expect(seen(b, c, NEUTRAL)).toMatchObject([{ p: 1, from: b, to: c, n: 5, result: 'echec' }]); // attaque vers le brouillard
    expect(seen(c, b, 1)).toMatchObject([{ p: 1, from: c, to: b, n: 5, result: 'transfert' }]); // renfort venu du brouillard
    const s = board({ [id(a)]: [0, 3], [id(b)]: [NEUTRAL, 2], [id(c)]: [1, 9] }), r = run(s, {}, { moves: [mv(id(c), id(b), 8)] });
    expect(r.seen[0].filter((e) => e.k === 'move')).toMatchObject([{ p: 1, from: c, to: b, n: 8, result: 'conquete' }]); expect(viewFor(r.state, 0).owner[c]).toBe(UNKNOWN); // attaque venue du brouillard
  });
  it('en brouillard léger, une conquête lointaine ne montre que la couleur', () => {
    const s = board(pos, { fog: 'leger' }); const r = resolveTurn(s, [none, sanitize(s, 1, { ...none, moves: [mv('rennes', 'vitre', 8)] })]);
    expect(r.seen[0].filter((e) => e.patch.length)).toEqual([{ k: 'vue', p: -1, patch: [[at('vitre'), 1, null]] }]);
  });
  it('le Voile cache ses effectifs, même au contact et dans le journal', () => {
    const s = board({ rennes: [0, 9], vitre: [1, 9] }, { factions: true }, ['aucun', 'voile']); expect(viewFor(s, 0).armies[at('vitre')]).toBeNull();
    const r = run(s, {}, { deploy: [{ t: at('vitre'), n: 5 }], moves: [mv('vitre', 'fougeres', 4)] });
    for (const e of r.seen[0]) { if (e.k === 'deploy' || e.k === 'move') expect(e.n).toBeNull(); for (const p of e.patch) if (p[1] === 1) expect(p[2]).toBeNull(); }
  });
  it('rejouer les changements visibles redonne exactement la vue du tour suivant', () => {
    for (const fog of ['normal', 'leger', 'aucun'] as const) for (let seed = 1; seed < 12; seed++) {
      let s = createGame(4, seed, { fog, factions: true }, ['voile', 'horde', 'bastion', 'moisson']);
      for (let k = 0; k < 14 && s.winner === null; k++) {
        const v = s.players.map((_, p) => viewFor(s, p)), r = resolveTurn(s, v.map((x, p) => sanitize(s, p, botOrders(x, GENES, Math.random))));
        v.forEach((x, p) => { const o = x.owner.slice(), a = x.armies.slice(); for (const e of r.seen[p]) for (const [t, w, n] of e.patch) { o[t] = w; a[t] = n; } const w = viewFor({ ...r.state, scouting: [] }, p); expect(o).toEqual(w.owner); expect(a).toEqual(w.armies); });
        s = r.state;
      }
    }
  });
});
describe('cartes', () => {
  it('bombe : la moitié des armées, sur un voisin seulement', () => {
    const s = give(board({ rennes: [0, 9], vitre: [1, 9], brest: [1, 9] }), 'bombe');
    expect(run(s, { cards: [{ id: 90, target: at('vitre') }] }).state.armies[at('vitre')]).toBe(4); expect(sanitize(s, 0, { ...none, cards: [{ id: 90, target: at('brest') }] }).cards).toEqual([]);
  });
  it('échange, renfort et rempart', () => {
    let r = run(give(board({ rennes: [0, 9], quimper: [0, 2], brest: [1, 3] }), 'echange'), { cards: [{ id: 90, target: at('rennes'), target2: at('quimper') }] }).state; expect([r.armies[at('rennes')], r.armies[at('quimper')]]).toEqual([2, 9]);
    r = run(give(board({ rennes: [0, 1], brest: [1, 3] }), 'renfort'), { cards: [{ id: 90 }], deploy: [{ t: at('rennes'), n: 10 }] }).state; expect(r.armies[at('rennes')]).toBe(11);
    r = run(give(board({ rennes: [0, 5], vitre: [1, 9] }), 'rempart'), { cards: [{ id: 90, target: at('rennes') }] }, { moves: [mv('vitre', 'rennes', 8)] }).state; expect([r.owner[at('rennes')], r.armies[at('vitre')]]).toEqual([1, 1]);
  });
});
describe('leurre', () => {
  const t = at('rennes'), foe = at('vitre'), start = (over = {}) => give(board({ rennes: [0, 3], vitre: [1, 9] }, over), 'leurre'), play = { cards: [{ id: 90, target: t }] };
  const seenBy = (s: GameState, p: number) => viewFor(s, p).armies[t];
  it('les autres voient 10 armées de trop pendant 3 tours, puis la vérité', () => {
    let r = run(start(), play); const shown: unknown[] = [];
    for (let k = 0; k < 4; k++) { shown.push([seenBy(r.state, 0), seenBy(r.state, 1)]); r = run(r.state, {}); }
    expect(shown).toEqual([[3, 13], [3, 13], [3, 13], [3, 3]]);
  });
  it('rien, dans ce que reçoit un adversaire, ne le distingue d’un renfort', () => {
    for (const deploy of [[], [{ t, n: 2 }]]) {
      const n = deploy.length ? 2 : 0, lie = run(start({ baseIncome: 50 }), { ...play, deploy }), true10 = start({ baseIncome: 50 }); true10.players[0].cards = [];
      const real = run(true10, { deploy: [{ t, n: n + 10 }] });
      const clean = (s: GameState) => JSON.stringify({ ...viewFor(s, 1), settings: 0 });
      expect(JSON.stringify(lie.seen[1])).toBe(JSON.stringify(real.seen[1])); expect(clean(lie.state)).toBe(clean(real.state));
      expect(JSON.stringify(lie.seen[1]) + clean(lie.state)).not.toMatch(/leurre|lures/);
      expect(lie.seen[0].filter((e) => e.k === 'deploy').map((e: any) => e.n)).toEqual(deploy.map((d) => d.n));
    }
  });
  it('une bombe divise l’effectif affiché', () => {
    const s = run(start(), play).state; s.players[1].cards.push({ id: 5, type: 'bombe', from: 'coffre', turn: 1 }); const r = run(s, {}, { cards: [{ id: 5, target: t }] });
    expect([seenBy(r.state, 0), seenBy(r.state, 1)]).toEqual([1, 6]); expect(r.seen.map((l) => (l.find((e) => e.k === 'card') as any).n)).toEqual([2, 7]);
  });
  it('il suit un échange', () => {
    const s = run(start({}), play).state; s.owner[at('brest')] = 0; s.armies[at('brest')] = 1; s.players[0].cards.push({ id: 7, type: 'echange', from: 'coffre', turn: 1 });
    const r = run(s, { cards: [{ id: 7, target: t, target2: at('brest') }] }).state; expect(r.lures!.map((l) => [l.t, l.n])).toEqual([[at('brest'), 10]]); expect(seenBy(r, 1)).toBe(1);
  });
  it('il disparaît avec le territoire et ne passe pas au vainqueur', () => {
    const r = run(run(start(), play).state, {}, { moves: [mv('vitre', 'rennes', 9)] }); expect(r.state.owner[t]).toBe(1); expect(r.state.lures).toBeUndefined(); expect(viewFor(r.state, 1).armies[t]).toBe(r.state.armies[t]);
    expect(r.seen[1].some((e) => e.k === 'leurre' && e.why === 'pris')).toBe(true);
  });
  it('se pose chez soi, et jamais tiré par un peuple aux effectifs cachés', () => {
    expect(sanitize(start(), 0, { ...none, cards: [{ id: 90, target: foe }] }).cards).toEqual([]);
    for (let k = 0; k < 150; k++) { const s = board({ rennes: [0, 9], brest: [1, 5] }, { creep: true, factions: true }); s.players[0].faction = 'voile'; s.creeps = [foe]; s.rng = k * 7919; for (const c of run(s, { moves: [mv('rennes', 'vitre', 8)] }).state.players[0].cards) expect(c.type).not.toBe('leurre'); }
  });
});
describe('pacte du diable', () => {
  const start = (over = {}) => give(board({ rennes: [0, 1], brest: [1, 3] }, over), 'pacte');
  it('+10 tout de suite, puis 3 de moins pendant 4 tours', () => {
    const full = viewFor(start(), 0).income; let s = run(start(), { cards: [{ id: 90 }], deploy: [{ t: at('rennes'), n: full + 10 }] }).state; expect(s.armies[at('rennes')]).toBe(11 + full);
    const got: number[] = []; for (let k = 0; k < 5; k++) { got.push(viewFor(s, 0).income); s = run(s, {}).state; } expect(got).toEqual([full - 3, full - 3, full - 3, full - 3, full]); expect(viewFor(s, 0).debt).toBeUndefined();
  });
  it('jamais sous zéro : ce qui manque reste dû', () => {
    let s = run(start({ baseIncome: 2 }), { cards: [{ id: 90 }] }).state; expect([viewFor(s, 0).income, viewFor(s, 0).due, viewFor(s, 0).debt]).toEqual([0, 2, 12]); s = run(s, {}).state; expect(viewFor(s, 0).debt).toBe(10);
  });
  it('les autres n’en savent rien', () => { const r = run(start(), { cards: [{ id: 90 }] }); expect(JSON.stringify([r.seen[1], viewFor(r.state, 1)])).not.toMatch(/"type":"pacte|debt/); });
  it('une partie commencée avant ces cartes continue', () => {
    const s = board({ rennes: [0, 9], brest: [1, 5] }, { creep: true }); s.creeps = [at('vitre')]; const c: any = s.settings.chest = { ...s.settings.chest }; delete c.leurre; delete c.pacte;
    expect(run(s, { moves: [mv('rennes', 'vitre', 8)] }).state.players[0].cards).toHaveLength(1);
  });
});
describe('les neuf cartes du 28 décembre', () => {
  const R = at('rennes'), V = at('vitre'), B = at('brest'), card = (target?: number) => ({ cards: [{ id: 90, ...(target !== undefined ? { target } : {}) }] });
  const start = (type: string, p: Record<string, [number, number]> = { rennes: [0, 3], vitre: [1, 9] }, over: Partial<Settings> = {}) => give(board(p, { mode: 'conquete', ...over }), type), inc = (s: GameState, p = 0) => viewFor(s, p).income;
  const wait = (s: GameState, n: number) => { for (let k = 0; k < n; k++) s = run(s, {}).state; return s; }, other = (r: { state: GameState; seen: unknown[] }) => JSON.stringify([r.seen[1], { ...viewFor(r.state, 1), settings: 0 }]);
  it('Quitte ou double : les renforts du tour sont doublés ou perdus, une fois sur deux', () => {
    const got = Array.from({ length: 200 }, (_, k) => { const s = start('quitte', { rennes: [0, 3], brest: [1, 3] }); s.rng = k * 7919; const r = run(s, { ...card(), deploy: [{ t: R, n: 5 }] }); expect(other(r)).not.toMatch(/quitte/); return r.state.armies[R]; });
    expect([...new Set(got)].sort((a, b) => a - b)).toEqual([3, 13]); expect(got.filter((x) => x === 13).length).toBeGreaterThan(75); expect(got.filter((x) => x === 13).length).toBeLessThan(125);
  });
  it('Placement : 6 renforts de moins, 10 de plus trois tours plus tard', () => {
    const s = start('placement', { rennes: [0, 3], brest: [1, 3] }, { baseIncome: 8 }), r = run(s, { ...card(), deploy: [{ t: R, n: 2 }, { t: R, n: 1 }] }); expect(r.state.armies[R]).toBe(5); expect(other(r)).not.toMatch(/placement|credit/);
    const b = inc(s); expect([0, 1, 2, 3].map((k) => inc(wait(r.state, k)))).toEqual([b, b, b + 10, b]);
    expect(sanitize(start('placement', undefined, { baseIncome: 5 }), 0, { ...none, ...card() }).cards).toEqual([]); // pas de quoi payer
  });
  it('Assurance : 2 renforts par territoire perdu, au tour suivant seulement', () => {
    const s = start('assurance', { rennes: [0, 0], vitre: [1, 9], brest: [0, 4] }), free = structuredClone(s), hit = { moves: [mv('vitre', 'rennes', 5)] }, r = run(s, card(), hit), bare = run(free, {}, hit);
    expect(r.state.owner[R]).toBe(1); expect(inc(r.state) - inc(bare.state)).toBe(2); expect(inc(wait(r.state, 1))).toBe(inc(wait(bare.state, 1))); expect(other(r)).not.toMatch(/assurance|credit/); expect(inc(run(s, card()).state)).toBe(inc(s));
  });
  it('Embuscade : vide pour les autres, renforts compris, jusqu’à la première attaque', () => {
    const r = run(start('embuscade', { rennes: [0, 6], vitre: [1, 9] }), { ...card(R), deploy: [{ t: R, n: 2 }] }); expect([viewFor(r.state, 0).armies[R], viewFor(r.state, 1).armies[R]]).toEqual([8, 0]); expect(other(r)).not.toMatch(/embuscade|lures|"deploy","p":0/);
    const later = wait(r.state, 4); expect(viewFor(later, 1).armies[R]).toBe(0);
    const a = run(later, {}, { moves: [mv('vitre', 'rennes', 2)] }); expect(a.state.owner[R]).toBe(0); expect(a.state.lures).toBeUndefined(); expect(a.seen[1].some((e) => e.k === 'embuscade')).toBe(true); expect(viewFor(a.state, 1).armies[R]).toBe(a.state.armies[R]);
    const out = run(later, { moves: [mv('rennes', 'vitre', 7)] }); expect(out.seen[1].findIndex((e) => e.k === 'embuscade')).toBeLessThan(out.seen[1].findIndex((e) => e.k === 'move')); expect(out.state.lures).toBeUndefined();
  });
  const hot = (s: GameState) => s.players.map((p) => p.potato ?? 0);
  it('Patate chaude : jouée dès le coffre, elle coûte 2 renforts et passe au joueur à qui on prend un territoire', () => {
    const s = board({ rennes: [0, 12], brest: [1, 5] }, { creep: true, mode: 'conquete' }); s.creeps = [V]; s.players.forEach((p) => { p.chests = [V]; }); s.settings.chest = Object.fromEntries(CARD_TYPES.map((c) => [c, +(c === 'patate')])) as any;
    const r = run(s, { moves: [mv('rennes', 'vitre', 9)] }); expect(hot(r.state)).toEqual([1, 0]); expect(r.state.players[0].cards).toEqual([]); expect(viewFor(r.state, 1).players[0].potato).toBe(1); expect(r.seen[1].some((e) => e.k === 'patate')).toBe(true);
    const cool = structuredClone(r.state); delete cool.players[0].potato; expect(inc(r.state)).toBe(inc(cool) - 2);
    const near = structuredClone(r.state); near.owner[at('fougeres')] = 1; near.armies[at('fougeres')] = 0; near.armies[V] = 9; expect(hot(run(near, { moves: [mv('vitre', 'fougeres', 5)] }).state)).toEqual([0, 1]);
    near.owner[at('fougeres')] = NEUTRAL; expect(hot(run(near, { moves: [mv('vitre', 'fougeres', 5)] }).state)).toEqual([1, 0]);
  });
  it('Bombe à retardement : vue de tous, elle rase le territoire trois tours plus tard', () => {
    let s = run(start('retard', { rennes: [0, 3], vitre: [1, 9], brest: [1, 4] }), card(B)).state; for (const p of [0, 1]) expect(viewFor(s, p).fuses).toEqual([{ t: B, until: 4 }]);
    s = wait(s, 2); expect([s.owner[B], s.armies[B]]).toEqual([1, 4]); const r = run(s, {}); expect([r.state.owner[B], r.state.armies[B], r.state.fuses]).toEqual([NEUTRAL, 0, undefined]); for (const p of [0, 1]) expect(r.seen[p].some((e) => e.k === 'boum')).toBe(true);
    s = wait(run(start('retard', { rennes: [0, 3], brest: [1, 4] }), card(B)).state, 3); expect([s.owner[B], s.armies[B], s.players[1].alive]).toEqual([1, 0, true]); // dernier territoire : il reste à son joueur
  });
  it('Chasse au trésor : trois coffres gardés, connus de tous', () => {
    const s = start('tresor', undefined, { creep: true }); s.creeps = []; s.players.forEach((p) => { p.chests = []; }); const r = run(s, card()).state;
    expect(r.creeps).toHaveLength(3); for (const t of r.creeps!) { expect(r.owner[t]).toBe(NEUTRAL); expect(r.armies[t]).toBe(CREEP_ARMIES); expect(map.territories[t].hill).toBeFalsy(); } for (const p of [0, 1]) expect(viewFor(r, p).creeps).toEqual(r.creeps);
  });
  it('Colons : un neutre caché est gagné avec sa garnison, sinon aucun renfort ce tour-ci', () => {
    const Q = at('quimper'), s = start('colons', { rennes: [0, 3], brest: [1, 4] }), play = { ...card(Q), deploy: [{ t: R, n: 5 }] }, won = run(s, play).state; expect([won.owner[Q], won.armies[Q], won.armies[R]]).toEqual([0, 2, 8]);
    const r = run(s, { ...play, ...card(B) }); expect([r.state.owner[B], r.state.armies[R]]).toEqual([1, 3]); expect(other(r)).not.toMatch(/colons/); expect(r.seen[0].some((e) => e.k === 'card' && e.type === 'colons' && e.won === false)).toBe(true);
    expect(inc(r.state)).toBe(inc(s)); // la perte ne dure qu'un tour
    const legal = (x: GameState, t: number) => sanitize(x, 0, { ...none, ...card(t) }).cards.length; expect([legal(s, V), legal(s, Q), legal(s, B)]).toEqual([0, 1, 1]); // le refus ne dit rien d'un territoire caché
    expect(legal(start('colons', { rennes: [0, 3], brest: [1, 4] }, { mode: 'collines' }), at('arree'))).toBe(0); expect(legal(start('colons', undefined, { fog: 'leger' }), Q)).toBe(0);
  });
  it('Appel aux armes : une armée dans chaque territoire vide, huit au plus, utilisable le jour même', () => {
    const s = start('appel', { rennes: [0, 0], vitre: [1, 0], brest: [0, 4] }, { guard: false }), r = run(s, { ...card(), moves: [mv('rennes', 'vitre', 1)] }); expect([r.state.owner[V], r.state.armies[B]]).toEqual([0, 4]);
    const all = start('appel'); all.owner.fill(0); all.armies.fill(0); all.owner[V] = 1; const next = run(all, card()).state; expect(next.armies.filter((a) => a === 1)).toHaveLength(8); for (const t of map.territories[V].adj) expect(next.armies[t]).toBe(1);
  });
  it('sur des parties entières, le journal redonne la vue, rien ne fuit, et la résolution est la même sans journal', () => {
    let secret = 0;
    for (const fog of ['normal', 'leger', 'aucun'] as const) for (let seed = 1; seed < 9; seed++) {
      let s = createGame(4, seed, { fog, creep: true, mapId: 'bretagne2' }); const r = { rng: seed }, rnd = () => nextRandom(r);
      for (let k = 0; k < 14 && s.winner === null; k++) {
        s.players.forEach((p) => { if (p.alive) p.cards = Array.from({ length: 3 }, (_, i) => ({ id: 90 + i, type: CARD_TYPES[Math.floor(rnd() * CARD_TYPES.length)], from: 'coffre', turn: s.turn })); });
        const v = s.players.map((_, p) => viewFor(s, p)), o = v.map((x, p) => sanitize(s, p, botOrders(x, GENES, rnd))), res = resolveTurn(s, o); expect(resolveTurn(s, o, false).state).toEqual(res.state);
        v.forEach((x, p) => {
          const a = x.owner.slice(), b = x.armies.slice(); for (const e of res.seen[p]) for (const [t, w, n] of e.patch) { a[t] = w; b[t] = n; } const w = viewFor({ ...res.state, scouting: [] }, p); expect(a).toEqual(w.owner); expect(b).toEqual(w.armies);
          for (const l of res.state.lures ?? []) if (l.p !== p && w.armies[l.t] !== null && w.winner === null) { expect(w.armies[l.t]).toBe(l.zero ? 0 : res.state.armies[l.t] + l.n); secret++; }
          for (const e of res.seen[p]) if (e.k === 'card' && e.p !== p) { expect(['quitte', 'placement', 'assurance', 'embuscade', 'tresor', 'leurre', 'pacte']).not.toContain(e.type); expect(e.won).not.toBe(false); }
        });
        s = res.state;
      }
    }
    expect(secret).toBeGreaterThan(20);
  });
});
describe('longue-vue', () => {
  const D = distances(map)[at('rennes')], seen = (s: GameState) => viewFor(s, 0).armies.map((a, t) => (a === null ? -1 : t)).filter((t) => t >= 0), upTo = (d: number) => map.territories.map((_, t) => t).filter((t) => D[t] <= d);
  it('montre un territoire plus loin pendant un tour, puis plus rien', () => {
    const s = give(board({ rennes: [0, 1], brest: [1, 3] }), 'eclaireur'); expect(seen(s)).toEqual(upTo(1));
    const r = run(s, { cards: [{ id: 90 }] }).state; expect(seen(r)).toEqual(upTo(2)); expect(viewFor(r, 0).cards).toEqual([]); expect(seen(run(r, {}).state)).toEqual(upTo(1));
  });
  it('ne sort jamais d’un coffre sans brouillard', () => {
    const drawn = (fog: Settings['fog']) => { const got = new Set<string>(); for (let k = 0; k < 200; k++) { const s = board({ rennes: [0, 9], brest: [1, 5] }, { fog, creep: true }); s.creeps = [at('vitre')]; s.rng = k * 7919; for (const c of run(s, { moves: [mv('rennes', 'vitre', 8)] }).state.players[0].cards) got.add(c.type); } return [...got].sort(); };
    expect(drawn('aucun')).toEqual(['appel', 'assurance', 'bombe', 'echange', 'embuscade', 'leurre', 'pacte', 'placement', 'quitte', 'rempart', 'renfort', 'retard', 'tresor']); expect(drawn('normal')).toEqual(expect.arrayContaining(['eclaireur', 'colons'])); expect(drawn('leger')).not.toContain('colons');
  });
});
describe('ordres illégaux', () => {
  it('ignore tout ce qui n’est pas permis', () => {
    const s = board({ rennes: [0, 5], brest: [1, 5] });
    const o = sanitize(s, 0, { cards: [{ id: 7 }, null], deploy: [{ t: at('rennes'), n: 6 }, { t: at('brest'), n: 1 }, { t: at('rennes'), n: -3 }, { t: 999, n: 1 }], moves: [mv('brest', 'lesneven', 2), mv('rennes', 'brest', 2), { from: at('rennes'), to: at('vitre'), n: 1.5 }] });
    expect(o).toEqual(none); expect(sanitize(s, 0, 'x')).toEqual(none); expect(sanitize(s, 0, null)).toEqual(none);
  });
  it('seule la Horde peut enchaîner depuis une conquête, une seule fois', () => {
    const go = (f: string) => run(board({ rennes: [0, 20], brest: [1, 5] }, { factions: true }, [f, 'aucun']), { moves: [mv('rennes', 'vitre', 19), mv('vitre', 'fougeres', 15), mv('fougeres', 'saintmalo', 9)] }).state;
    expect(go('horde').owner[at('fougeres')]).toBe(0); expect(go('horde').owner[at('saintmalo')]).toBe(NEUTRAL); expect(go('aucun').owner[at('fougeres')]).toBe(NEUTRAL);
  });
  it('un second ordre de la Horde trop grand part avec les survivants, ou pas du tout si la prise échoue', () => {
    const go = (def: number) => run(board({ rennes: [0, 20], vitre: [1, def], brest: [1, 5] }, { factions: true, guard: false }, ['horde', 'aucun']), { moves: [mv('rennes', 'vitre', 20), mv('vitre', 'fougeres', 20)] });
    const won = go(5), sent = won.all.flatMap((e) => (e.k === 'move' ? [e] : [])); expect(won.state.owner[at('fougeres')]).toBe(0); expect(sent[1].n).toBe(20 - sent[0].lostA!); expect(sent[1].n).toBeLessThan(20);
    const lost = go(60); expect(lost.state.owner[at('vitre')]).toBe(1); expect(lost.state.owner[at('fougeres')]).toBe(NEUTRAL); expect(lost.all.filter((e) => e.k === 'move')).toHaveLength(1); expect(lost.all.some((e) => e.k === 'annule')).toBe(true);
  });
});
describe('les cartes du jeu', () => {
  const links = (m: (typeof MAPS)[string]) => m.territories.reduce((a, t) => a + t.adj.length, 0) / 2;
  it.each(Object.values(MAPS))('$name ($id) : voisinages réciproques, tout est relié, contours présents', (m) => {
    m.territories.forEach((t, i) => { expect(new Set(t.adj).size).toBe(t.adj.length); expect(t.region).toBeGreaterThanOrEqual(0); expect(t.d).toMatch(/^M.*Z$/); t.adj.forEach((a) => { expect(a).not.toBe(i); expect(m.territories[a].adj).toContain(i); }); });
    m.regions.forEach((r) => { expect(r.members.length).toBeGreaterThan(0); expect(r.d).toMatch(/^M.*Z$/); });
    expect(new Set(m.territories.map((t) => t.id)).size).toBe(m.territories.length); expect(m.hills.length).toBe(3);
    const seen = new Set([0]), q = [0]; while (q.length) for (const a of m.territories[q.pop()!].adj) if (!seen.has(a)) { seen.add(a); q.push(a); } expect(seen.size).toBe(m.territories.length);
  });
  it('Japon et Taïwan ont les régions, zones, liaisons et bonus de war.app', () => {
    const j = MAPS.japon, t = MAPS.taiwan, sum = (m: typeof j) => m.regions.reduce((a, r) => a + r.value, 0), v = (m: typeof j, id: string) => { const r = m.regions.find((x) => x.id === id)!; return [r.members.length, r.value]; };
    expect([j.territories.length, j.regions.length, links(j), sum(j)]).toEqual([142, 28, 306, 96]); expect([v(j, 'tokyo'), v(j, 'hokkaido'), v(j, 'kyoto')]).toEqual([[8, 7], [9, 5], [1, 1]]);
    expect([t.territories.length, t.regions.length, links(t), sum(t)]).toEqual([301, 73, 696, 342]); expect([v(t, 'taipei'), v(t, 'north-nantou'), v(t, 'penghu')]).toEqual([[7, 8], [4, 4], [1, 0]]);
  });
  it('Mini World a les régions, zones, liaisons et bonus de war.app, et fait le tour de la Terre', () => {
    const m = MAPS.miniworld, at = (id: string) => m.territories.findIndex((t) => t.id === id), v = (id: string) => { const r = m.regions.find((x) => x.id === id)!; return [r.members.length, r.value]; };
    expect([m.territories.length, m.regions.length, links(m), m.regions.reduce((a, r) => a + r.value, 0)]).toEqual([183, 37, 400, 103]); expect([v('australie'), v('scandinavie'), v('terres-isolees')]).toEqual([[6, 4], [5, 3], [8, 0]]);
    const [l, r] = m.wrap!, far = m.seaLinks.filter(([a, b]) => Math.abs(m.territories[a].x - m.territories[b].x) > (r - l) / 2).map((p) => p.map((t) => m.territories[t].id).sort().join(' '));
    expect(far.sort()).toEqual(['bethel tchoukotka', 'hawai iles-salomon', 'hawai japon', 'iles-salomon samoa', 'nouvelle-zelande-du-nord tahiti']); expect(m.territories[at('bethel')].adj).toContain(at('tchoukotka'));
  });
  it('Tremac : 160 lieux-dits, deux rives reliées par deux ponts', () => { const m = MAPS.tremac; expect([m.territories.length, m.regions.length, m.seaLinks!.length]).toEqual([160, 33, 2]); expect(m.regions.every((r) => r.value === r.members.length - 1)).toBe(true); });
  it.each(['gues', 'cloitre'])('%s : quatre bases aux mêmes distances du centre et de leurs voisines', (id) => {
    const m = MAPS[id], D = distances(m), H = m.starts![4], gap = (a: number[], b: number[]) => Math.min(...a.flatMap((x) => b.map((y) => D[x][y])));
    expect(m.regions.length).toBe(33); expect(new Set(H.map((h) => gap(h, [m.hills[0]]))).size).toBe(1); expect(new Set(H.map((h, k) => gap(h, H[(k + 1) % 4]))).size).toBe(1);
    H.forEach((h) => expect(new Set(h.map((t) => m.territories[t].region)).size).toBe(1)); expect(m.starts![2]).toEqual([H[0], H[2]]);
  });
  it.each(SIMON)('%s : des monuments complets, hors des départs et des coffres', (id) => {
    const m = MAPS[id], S = sitesOf(m); expect(OFFERED).toContain(id); expect(S.length).toBeGreaterThan(10);
    for (const t of S) { const x = m.territories[t].site!; expect(x.name && x.pic).toBeTruthy(); expect(x.text.length).toBeGreaterThan(40); expect(x.kind === 'merveille' ? x.income : x.kind === 'forteresse' ? x.defense : x.sight).toBeGreaterThan(0); expect(m.territories[t].hill).toBe(false); }
    for (let seed = 1; seed < 8; seed++) { const s = createGame(4, seed, { mapId: id, creep: true }); for (const t of S) { expect(s.owner[t]).toBe(NEUTRAL); expect(s.creeps).not.toContain(t); expect(s.armies[t]).toBe(m.territories[t].site!.neutral); } }
  });
  it('Paris : la Seine ne se passe que par les ponts de 1789', () => {
    const m = MAPS.paris, T = m.territories, at = (id: string) => T.findIndex((t) => t.id === id), cut = new Set(m.seaLinks!.map((l) => [...l].sort().join())), seen = new Set([at('le-louvre')]), todo = [...seen];
    while (todo.length) { const a = todo.pop()!; for (const b of T[a].adj) if (!cut.has([a, b].sort().join()) && !seen.has(b)) { seen.add(b); todo.push(b); } }
    expect(m.seaLinks!.length).toBe(12); expect(seen.has(at('la-bastille'))).toBe(true); for (const id of ['la-sorbonne', 'les-invalides', 'notre-dame', 'lile-saint-louis']) expect(seen.has(at(id))).toBe(false);
  });
  it('un monument sert à qui le tient : renforts, défense, vue', () => {
    const s = createGame(2, 1, { mapId: 'france', mode: 'conquete' }), T = MAPS.france.territories, at = (id: string) => T.findIndex((t) => t.id === id), before = incomeOf(s, 0);
    const mont = at('mont-saint-michel'), fort = at('carcassonne'), phare = at('quimper'), D = distances(MAPS.france);
    s.owner[mont] = 0; expect(incomeOf(s, 0)).toBe(before + 2);
    s.owner[phare] = 0; const seen = viewFor(s, 0).owner; D[phare].forEach((d, t) => { if (d <= 3) expect(seen[t]).not.toBe(UNKNOWN); });
    // 7 contre 4 défenseurs : 4 pertes à 0,9, et 3 seulement à 0,7.
    const from = T[fort].adj[0]; s.owner[from] = 0; s.armies[from] = 7; const r = resolveTurn(s, [{ cards: [], deploy: [], moves: [{ from, to: fort, n: 7 }] }, null]).state;
    expect([r.owner[fort], r.armies[fort]]).toEqual([0, 3]);
  });
  it('Kelt’s Trunk : deux boules de six régions à 7 de bonus, une colline au cœur de chacune', () => {
    const m = MAPS.kelt, balls = m.regions.filter((r) => r.id.startsWith('la-boule')); expect(balls.map((r) => [r.members.length, r.value])).toEqual([[6, 7], [6, 7]]);
    balls.forEach((r, i) => expect(r.members).toContain(m.hills[i])); expect(m.regions.filter((r) => !balls.includes(r)).every((r) => r.value === r.members.length - 1)).toBe(true);
  });
  it('la grande Bretagne a au moins quatre fois plus de régions que la première', () => expect(MAPS.bretagne2.territories.length).toBeGreaterThanOrEqual(4 * MAPS.bretagne.territories.length));
  it('la distribution donne quatre régions à chacun, sans contact au premier tour', () => {
    for (const id of OFFERED) for (const n of [2, 3, 4, 5]) for (let seed = 1; seed < 6; seed++) {
      const s = createGame(n, seed, { mapId: id }), D = distances(MAPS[id]);
      for (let p = 0; p < n; p++) expect(s.owner.filter((o) => o === p).length).toBe(4);
      s.owner.forEach((o, a) => s.owner.forEach((q, b) => { if (o >= 0 && q >= 0 && o !== q) expect(D[a][b]).toBeGreaterThan(1); }));
      MAPS[id].hills.forEach((h) => expect(s.owner[h]).toBe(NEUTRAL));
    }
  });
});
it('une partie est reproductible avec la même graine', () => expect(playGame([GENES, GENES, GENES], 42).state).toEqual(playGame([GENES, GENES, GENES], 42).state));

describe('choix du peuple au premier tour', () => {
  const fresh = (seed = 3) => createGame(4, seed, { factions: true });
  it('propose trois peuples différents à chacun, toujours les mêmes, sans changer la carte', () => {
    for (let seed = 1; seed < 30; seed++) {
      const s = fresh(seed), plain = createGame(4, seed, {});
      for (const p of s.players) { expect(new Set(p.offer).size).toBe(3); expect(p.offer!.every((f) => PLAYABLE.includes(f))).toBe(true); expect(p.faction).toBe('aucun'); }
      expect(s.players).toEqual(fresh(seed).players); expect(s.owner).toEqual(plain.owner); expect(plain.players[0].offer).toBeUndefined();
    }
  });
  it('n’accepte qu’un seul choix, parmi ceux proposés, et au premier tour', () => {
    const s = fresh(), [a, b] = s.players[0].offer!, other = PLAYABLE.find((f) => !s.players[0].offer!.includes(f))!;
    for (const bad of [other, 'aucun', 'toString', null, 3]) expect(chooseFaction(s, 0, bad)).toBe(false);
    expect(viewFor(s, 0).offer).toHaveLength(3); expect(chooseFaction(s, 0, a)).toBe(true); expect(viewFor(s, 0).offer).toBeUndefined(); expect(chooseFaction(s, 0, b)).toBe(false);
    const late = resolveTurn(fresh(), [none, none, none, none]).state; expect(chooseFaction(late, 0, a)).toBe(false);
  });
  it('garde les peuples et les offres secrets jusqu’à la fin du premier tour', () => {
    const s = createGame(4, 3, { factions: true, fog: 'aucun' }), blank = JSON.stringify(viewFor(s, 0));
    s.players[1].faction = 'voile'; s.players[2].faction = 'moisson'; s.players[3].faction = 'bastion';
    expect(JSON.stringify(viewFor(s, 0))).toBe(blank); // rien ne change pour les autres, pas même les effectifs du Voile
    chooseFaction(s, 0, s.players[0].offer![0]);
    const v = viewFor(s, 0), r = resolveTurn(s, [{ ...none, deploy: [{ t: s.owner.indexOf(0), n: 1 }] }, none, none, none]), w = viewFor(r.state, 0);
    expect(w.players.map((p) => p.faction)).toEqual(s.players.map((p) => p.faction)); expect(w.players.some((p) => p.hush)).toBe(false);
    const a = v.armies.slice(); for (const e of r.seen[0]) for (const [t, , n] of e.patch) a[t] = n; expect(a).toEqual(w.armies);
  });
  it('fait choisir les IA et les absents, sans toucher au choix des autres', () => {
    const s = fresh(), mine = s.players[0].offer![1]; chooseFaction(s, 0, mine); chooseMissing(s, () => 0.5);
    expect(s.players[0].faction).toBe(mine); for (const p of s.players) expect(p.offer).toContain(p.faction);
  });
});

describe('la Traque', () => {
  /** Attaque depuis `rennes` vers une région voisine, tenue par `owner` avec `d` armées. */
  const hit = (faction: 'traque' | 'aucun', n: number, owner: number, d: number, creep = false) => {
    const s = createGame(2, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete' }, [faction, 'aucun']), T = MAPS.bretagne.territories, a = T.findIndex((t) => t.id === 'rennes'), b = T.findIndex((t) => t.id === 'vitre');
    s.owner.fill(NEUTRAL); s.armies.fill(2); s.owner[T.findIndex((t) => t.id === 'brest')] = 1; s.owner[a] = 0; s.armies[a] = n; s.owner[b] = owner; s.armies[b] = d; if (creep) s.creeps = [b];
    const r = resolveTurn(s, [sanitize(s, 0, { ...none, moves: [{ from: a, to: b, n }] }), none]).state; return { taken: r.owner[b] === 0, left: r.armies[b], cards: r.players[0].cards.length };
  };
  it('prend un neutre avec 2 armées et un creep avec 4, là où il en faut 3 et 6', () => {
    expect(hit('traque', 2, NEUTRAL, 2)).toMatchObject({ taken: true, left: 1 }); expect(hit('aucun', 2, NEUTRAL, 2).taken).toBe(false); expect(hit('aucun', 3, NEUTRAL, 2).taken).toBe(true);
    expect(hit('traque', 4, NEUTRAL, CREEP_ARMIES, true)).toEqual({ taken: true, left: 1, cards: 1 }); expect(hit('aucun', 5, NEUTRAL, CREEP_ARMIES, true).taken).toBe(false); expect(hit('aucun', 6, NEUTRAL, CREEP_ARMIES, true).taken).toBe(true);
  });
  it('frappe moins fort les joueurs', () => { expect(hit('traque', 10, 1, 10).left).toBe(5); expect(hit('aucun', 10, 1, 10).left).toBe(4); });
});

describe('Corbeaux, Régicides, Ermites, Phénix', () => {
  const trio = (f: any[], p: Record<string, [number, number]>, opts: Partial<Settings> = {}) => {
    const s = createGame(f.length, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete', ...opts }, f); s.cycle = f.map((_, i) => i); s.turn = 3;
    s.owner.fill(NEUTRAL); s.armies.fill(2); for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const play = (s: GameState, ...o: Partial<Orders>[]) => resolveTurn(s, s.players.map((_, p) => sanitize(s, p, { ...none, ...o[p] })));
  it('les Corbeaux gagnent 1 par combat entre deux autres, pas les leurs ni ceux contre les neutres, et 2 au plus', () => {
    const s = trio(['corbeaux', 'aucun', 'aucun'], { brest: [0, 9], rennes: [1, 30], vitre: [2, 9] });
    const r = play(s, { moves: [mv('brest', 'lesneven', 4)] }, { moves: [mv('rennes', 'vitre', 2), mv('rennes', 'fougeres', 4)] }, { moves: [mv('vitre', 'rennes', 1)] }).state;
    expect([viewFor(r, 0).gains, viewFor(r, 0).income]).toEqual([2, 7]); expect(viewFor(play(r).state, 0).income).toBe(5); expect(viewFor(r, 1).gains).toBeUndefined();
    s.players[0].gains = 9; expect(viewFor(s, 0).income).toBe(7);
  });
  it('les Régicides frappent à 0,7 le seul joueur en tête, et plus personne quand c’est eux', () => {
    const p = { rennes: [0, 20], vitre: [1, 20], fougeres: [1, 1] } as Record<string, [number, number]>, hit = (s: GameState) => 20 - play(s, { moves: [mv('rennes', 'vitre', 10)] }).state.armies[at('vitre')];
    const s = trio(['regicides', 'aucun'], p); expect(viewFor(s, 0).crown).toEqual([1]); expect(viewFor(s, 1).crown).toBeUndefined(); expect(hit(s)).toBe(7);
    const tie = trio(['regicides', 'aucun'], { ...p, brest: [0, 1] }); expect(viewFor(tie, 0).crown).toEqual([]); expect(hit(tie)).toBe(6);
  });
  it('les Ermites touchent +3 jusqu’à 9 territoires', () => {
    const s = trio(['ermites', 'aucun'], { brest: [1, 5] }), T = map.territories, one = map.regions.map((r) => r.members[0]).concat(map.regions.map((r) => r.members[1])).filter((t) => t !== undefined && t !== at('brest'));
    const give = (n: number) => { s.owner.forEach((o, t) => { if (o === 0) s.owner[t] = NEUTRAL; }); one.slice(0, n).forEach((t) => { s.owner[t] = 0; }); return viewFor(s, 0).income - map.regions.filter((r) => r.members.every((t) => s.owner[t] === 0)).reduce((a, r) => a + r.value, 0); };
    expect(T.length).toBeGreaterThan(20); expect([give(9), give(10)]).toEqual([8, 5]);
  });
  it('le Phénix renaît une fois avec 20 armées, sur un neutre, puis meurt pour de bon', () => {
    let s = trio(['aucun', 'phenix', 'aucun'], { rennes: [0, 30], vitre: [1, 1], quimper: [2, 5] }); s.players[1].pieces = 2;
    const r = play(s, { moves: [mv('rennes', 'vitre', 9)] }), home = r.state.owner.indexOf(1);
    expect(r.state.players[1]).toMatchObject({ alive: true, reborn: true, pieces: 2 }); expect([r.state.owner.filter((o) => o === 1).length, r.state.armies[home], s.owner[home]]).toEqual([1, 20, NEUTRAL]); expect(r.state.winner).toBeNull();
    for (const p of [0, 2]) { const e = r.seen[p].find((x) => x.k === 'renait') as any; expect(e.t === undefined).toBe(viewFor(r.state, p).owner[home] === UNKNOWN); }
    s = r.state; const next = map.territories[home].adj[0]; s.owner[next] = 0; s.armies[next] = 60; s.armies[home] = 1;
    const end = play(s, { moves: [{ from: next, to: home, n: 50 }] }).state; expect(end.players[1].alive).toBe(false);
  });
});
it('sans neutre, le Phénix renaît chez le joueur en tête', () => {
  const s = createGame(3, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete' }, ['aucun', 'phenix', 'aucun']); s.cycle = [0, 1, 2]; s.turn = 9;
  s.owner.fill(0); s.armies.fill(3); s.owner[at('brest')] = 2; s.owner[at('vitre')] = 1; s.armies[at('vitre')] = 1; s.armies[at('rennes')] = 30;
  const r = resolveTurn(s, [sanitize(s, 0, { ...none, moves: [mv('rennes', 'vitre', 9)] }), none, none]).state, home = r.owner.indexOf(1);
  expect([r.players[1].alive, r.armies[home], r.owner[at('brest')]]).toEqual([true, 20, 2]);
});
describe('les Changelins', () => {
  const start = (p: Record<string, [number, number]>, f: any[] = ['aucun', 'changelins'], opts: Partial<Settings> = {}) => {
    const s = createGame(2, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete', ...opts }, f); s.cycle = [0, 1]; s.turn = 3; s.players[1].guise = 'bastion';
    s.owner.fill(NEUTRAL); s.armies.fill(2); map.territories.forEach((t) => { s.armies[at(t.id)] = t.neutral; }); for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const N = (id: string) => map.territories[at(id)].neutral;
  it('passent pour des neutres sur la carte et sous un autre nom dans la liste', () => {
    const s = start({ rennes: [0, 9], vitre: [1, 25] }), v = viewFor(s, 0), w = viewFor(s, 1);
    expect([v.owner[at('vitre')], v.armies[at('vitre')], v.players[1].faction, v.disguised]).toEqual([NEUTRAL, N('vitre'), 'bastion', undefined]); expect([w.owner[at('vitre')], w.armies[at('vitre')], w.players[1].faction, w.disguised]).toEqual([1, 25, 'changelins', true]);
  });
  it('renforts, conquêtes, attaques ratées et coffres pris sous les yeux d’un autre ne se voient pas', () => {
    const make = () => { const s = start({ rennes: [0, 9], vitre: [1, 25] }, undefined, { creep: true }); s.creeps = [at('fougeres')]; s.armies[at('fougeres')] = CREEP_ARMIES; s.armies[at('bain')] = 12; s.players.forEach((p) => { p.chests = s.creeps; }); return s; };
    const s = make(), quiet = run(make(), {}), r = run(s, {}, { deploy: [{ t: at('vitre'), n: 5 }], moves: [mv('vitre', 'fougeres', 10), ...(map.territories[at('vitre')].adj.includes(at('bain')) ? [mv('vitre', 'bain', 5)] : [])] });
    expect(r.state.owner[at('fougeres')]).toBe(1); expect(r.state.players[1].cards).toHaveLength(1);
    expect(r.seen[0]).toEqual(quiet.seen[0]); expect(viewFor(r.state, 0)).toEqual(viewFor(quiet.state, 0));
  });
  it('attaqués, ils se battent avec leurs vraies armées sans être nommés', () => {
    const r = run(start({ rennes: [0, 9], vitre: [1, 25] }), { moves: [mv('rennes', 'vitre', 9)] }), e = r.seen[0].find((x) => x.k === 'move') as any;
    expect(e).toMatchObject({ result: 'echec', def: NEUTRAL, lostA: 9, lostD: N('vitre') }); expect(r.state.armies[at('vitre')]).toBe(20);
    expect([viewFor(r.state, 0).owner[at('vitre')], viewFor(r.state, 0).armies[at('vitre')]]).toEqual([NEUTRAL, 0]); expect((r.seen[1].find((x) => x.k === 'move') as any).lostD).toBe(5);
  });
  it('se révèlent à leur première attaque contre un joueur, ou contre une colline', () => {
    const r = run(start({ rennes: [0, 9], vitre: [1, 25] }), {}, { moves: [mv('vitre', 'rennes', 3)] });
    expect(r.seen[0].map((e) => e.k)).toEqual(['demasque', 'move']); expect(viewFor(r.state, 0).players[1].faction).toBe('changelins'); expect(viewFor(r.state, 0).owner[at('vitre')]).toBe(1); expect(viewFor(r.state, 1).disguised).toBeUndefined();
    const s = start({ rennes: [0, 9], quimper: [1, 5] }, undefined, { mode: 'collines' }), h = map.hills[0], near = map.territories[h].adj[0]; s.owner[near] = 1; s.armies[near] = 20;
    expect(viewFor(run(s, {}, { moves: [{ from: near, to: h, n: 20 }] }).state, 0).players[1].faction).toBe('changelins');
  });
  it('ne donnent rien aux Corbeaux ni aux Régicides tant qu’ils sont cachés', () => {
    const s = createGame(3, 1, { mapId: 'bretagne', factions: true, mode: 'conquete' }, ['corbeaux', 'aucun', 'changelins']); s.turn = 3; s.owner.fill(NEUTRAL); s.owner[at('brest')] = 0; s.owner[at('rennes')] = 1; s.armies[at('rennes')] = 9; s.owner[at('vitre')] = 2;
    const r = resolveTurn(s, [none, sanitize(s, 1, { ...none, moves: [mv('rennes', 'vitre', 1)] }), none]).state; expect(viewFor(r, 0).income).toBe(5);
    const k = start({ rennes: [0, 9], vitre: [1, 5], fougeres: [1, 5] }, ['regicides', 'changelins']); expect(viewFor(k, 0).crown).toEqual([]);
  });
  it('ne sont proposés qu’avec le vrai brouillard', () => {
    const got = (fog: Settings['fog']) => { for (let seed = 0; seed < 60; seed++) if (createGame(4, seed, { factions: true, fog }).players.some((p) => p.offer!.includes('changelins'))) return true; return false; };
    expect([got('normal'), got('leger'), got('aucun')]).toEqual([true, false, false]);
  });
  it('sur des parties entières, rien ne les nomme avant qu’ils se révèlent, et le journal redonne toujours la vue', () => {
    // Trois cartes de coffre sont annoncées à tous avec leur joueur. Elles ne disent ni son peuple ni ses territoires.
    const open = (e: SeenEvent) => e.k === 'patate' || e.k === 'tresor' || (e.k === 'card' && e.type === 'retard');
    let hidden = 0;
    for (const mode of ['conquete', 'collines'] as const) for (let seed = 1; seed < 16; seed++) {
      let s = createGame(4, seed, { factions: true, creep: true, mode }, ['changelins', 'phenix', 'regicides', seed % 2 ? 'changelins' : 'corbeaux']); const bare = new Set<number>();
      for (let k = 0; k < 25 && s.winner === null; k++) {
        const v = s.players.map((_, p) => viewFor(s, p)), o = v.map((x, p) => sanitize(s, p, botOrders(x, GENES, Math.random))), r = resolveTurn(s, o); expect(resolveTurn(s, o, false).state).toEqual(r.state);
        for (const e of r.all) if (e.k === 'demasque') bare.add(e.p);
        s.players.forEach((_, p) => {
          const w = viewFor({ ...r.state, scouting: [] }, p), a = v[p].owner.slice(), b = v[p].armies.slice(); for (const e of r.seen[p]) for (const [t, q, n] of e.patch) { a[t] = q; b[t] = n; } expect(a).toEqual(w.owner); expect(b).toEqual(w.armies);
          if (!w.players[p].alive || w.winner !== null) return;
          r.state.players.forEach((pl, q) => { if (q === p || pl.faction !== 'changelins' || !pl.alive || bare.has(q)) return; hidden++; expect(w.owner).not.toContain(q); expect(w.players[q].faction).not.toBe('changelins'); expect(r.seen[p].some((e) => ('p' in e && e.p === q && !open(e)) || (e.k === 'move' && e.def === q))).toBe(false); });
        });
        s = r.state;
      }
    }
    expect(hidden).toBeGreaterThan(200);
  }, 30000);
});

describe('Berserkers, Volatils, Hydre, Maudits, Parasites, Marchands, Fangeux', () => {
  const duel = (f: any[], p: Record<string, [number, number]>) => {
    const s = createGame(f.length, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete' }, f); s.cycle = f.map((_, i) => i); s.turn = 3;
    s.owner.fill(NEUTRAL); s.armies.fill(2); for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const near = map.territories[at('vitre')].adj, zone = (id: string) => map.regions.find((r) => r.id === id)!;
  const hold = (s: GameState, r: { members: number[] }, p: number) => { for (const t of r.members) { s.owner[t] = p; s.armies[t] = 1; } };
  it('les Berserkers attaquent à 0,7 et se découvrent là où ils ont attaqué', () => {
    const s = duel(['berserkers', 'aucun'], { rennes: [0, 30], vitre: [1, 30], brest: [1, 5] });
    expect(30 - run(s, { moves: [mv('rennes', 'vitre', 10)] }).state.armies[at('vitre')]).toBe(7);
    // Le joueur 0 a échoué contre Fougères avec 1 armée : Rennes garde 29 armées, qui ne défendent plus qu'à 0,5.
    const r = run(s, { moves: [mv('rennes', 'fougeres', 1)] }, { moves: [mv('vitre', 'rennes', 20)] }).state; expect(30 - r.armies[at('vitre')]).toBe(Math.round(29 * 0.5));
    expect(30 - run(s, {}, { moves: [mv('vitre', 'rennes', 25)] }).state.armies[at('vitre')]).toBe(21);
  });
  it('un territoire des Volatils tue 1 armée chez ses voisins ennemis, pas chez les neutres ni chez eux', () => {
    const s = duel(['aucun', 'volatils'], { rennes: [0, 30], vitre: [1, 1], brest: [1, 5] }); for (const a of near) if (a !== at('rennes')) { s.owner[a] = NEUTRAL; s.armies[a] = 5; }
    const mine = near.find((a) => a !== at('rennes'))!; s.owner[mine] = 1; const r = run(s, { moves: [mv('rennes', 'vitre', 10)] });
    expect(r.state.armies[at('rennes')]).toBe(19); expect(r.state.armies[at('vitre')]).toBe(10); expect(r.state.armies[mine]).toBe(5); expect(r.all.filter((e) => e.k === 'effet')).toEqual([{ k: 'effet', p: 1, type: 'explosion', t: at('vitre') }]);
  });
  it('l’Hydre repousse chez le voisin le moins défendu de ce qu’elle perd', () => {
    const s = duel(['aucun', 'hydre'], { rennes: [0, 30], vitre: [1, 1], brest: [1, 5] }), kin = near.filter((a) => a !== at('rennes')); kin.forEach((a, i) => { s.owner[a] = 1; s.armies[a] = 9 - i; });
    const r = run(s, { moves: [mv('rennes', 'vitre', 10)] }).state; expect(kin.map((a) => r.armies[a])).toEqual(kin.map((_, i) => 9 - i + +(i === kin.length - 1))); expect(kin.length).toBeGreaterThan(1);
  });
  it('chaque territoire pris aux Maudits coûte 1 renfort au tour suivant, une seule fois, et seul le conquérant le lit', () => {
    const p: Record<string, [number, number]> = { rennes: [0, 30], vitre: [1, 1], fougeres: [1, 1], brest: [1, 5] }, go = (f: string) => run(duel(['aucun', f], p), { moves: [mv('rennes', 'vitre', 10), mv('rennes', 'fougeres', 10)] });
    const r = go('maudits'), v = viewFor(r.state, 0), full = viewFor(go('aucun').state, 0).income; expect([v.income, v.owed]).toEqual([full - 2, 2]); expect(viewFor(r.state, 1).income).toBe(5);
    expect(r.seen.map((l) => l.filter((e) => e.k === 'maudit').length)).toEqual([1, 0]); const w = viewFor(run(r.state, {}).state, 0); expect([w.income, w.owed]).toEqual([full, undefined]);
    r.state.players[0].owed = 9; expect(viewFor(r.state, 0).income).toBe(0);
  });
  it('les Parasites touchent la moitié du plus gros bonus voisin, sans trahir un joueur déguisé', () => {
    const big = map.regions.slice().sort((a, b) => b.value - a.value)[0], edge = big.members.flatMap((t) => map.territories[t].adj).find((t) => !big.members.includes(t))!;
    const go = (f: string) => { const s = duel(['parasites', f], {}); hold(s, big, 1); s.owner[edge] = 0; return s; };
    expect(viewFor(go('aucun'), 0).income).toBe(4 + Math.floor(big.value / 2 + 0.5)); expect(viewFor(go('aucun'), 1).income).toBe(5 + big.value); expect(viewFor(go('changelins'), 0).income).toBe(4);
    const far = go('aucun'); far.owner[edge] = NEUTRAL; far.owner[map.territories.findIndex((_, t) => distances(map)[t][big.members[0]] > 4)] = 0; expect(viewFor(far, 0).income).toBe(4);
  });
  it('les Marchands ouvrent un coffre toutes les 3 zones, chacune comptée une fois', () => {
    const s = duel(['marchands', 'aucun'], { brest: [1, 5] }), z = map.regions.filter((r) => !r.members.includes(at('brest'))); hold(s, z[0], 0); hold(s, z[1], 0);
    let r = run(s, {}); expect([r.state.players[0].cards.length, viewFor(r.state, 0).zones]).toEqual([0, 2]); r.state.owner[z[0].members[0]] = NEUTRAL; r = run(r.state, {}); r.state.owner[z[0].members[0]] = 0; r = run(r.state, {}); expect(viewFor(r.state, 0).zones).toBe(2);
    hold(r.state, z[2], 0); r = run(r.state, {}); expect(r.state.players[0].cards).toHaveLength(1); expect(r.seen[0].some((e) => e.k === 'coffre' && e.type)).toBe(true); expect(r.seen[1].some((e) => e.k === 'coffre')).toBe(false); expect(run(r.state, {}).state.players[0].cards).toHaveLength(1);
  });
  it('les Fangeux annulent le bonus des zones adverses qu’ils bordent, et le joueur le sait', () => {
    const R = zone('rennes'), edge = R.members.flatMap((t) => map.territories[t].adj).find((t) => !R.members.includes(t))!, s = duel(['aucun', 'fangeux'], {}); hold(s, R, 0); s.owner[edge] = 1;
    expect([viewFor(s, 0).income, viewFor(s, 0).broken]).toEqual([5, [map.regions.indexOf(R)]]); s.owner[edge] = NEUTRAL; s.owner[map.territories.findIndex((_, t) => distances(map)[t][R.members[0]] > 4)] = 1; expect([viewFor(s, 0).income, viewFor(s, 0).broken]).toEqual([5 + R.value, undefined]);
  });
  it('sur des parties entières, le journal redonne la vue et la résolution est la même sans journal', () => {
    const all = ['berserkers', 'volatils', 'hydre', 'maudits', 'parasites', 'marchands', 'fangeux', 'voile', 'changelins', 'phenix', 'pestiferes', 'assassins', 'spectres', 'araignees', 'gobelins', 'elfes'] as const, kinds = new Set<string>();
    for (let seed = 1; seed < 21; seed++) {
      let s = createGame(4, seed, { factions: true, creep: true, mode: seed % 2 ? 'conquete' : 'collines' }, [0, 3, 5, 7].map((k) => all[(seed + k) % all.length]));
      for (let k = 0; k < 25 && s.winner === null; k++) {
        const v = s.players.map((_, p) => viewFor(s, p)), o = v.map((x, p) => sanitize(s, p, botOrders(x, GENES, Math.random))), r = resolveTurn(s, o); expect(resolveTurn(s, o, false).state).toEqual(r.state); expect(Math.min(...r.state.armies)).toBeGreaterThanOrEqual(0);
        for (const e of r.all) if (e.k === 'effet') kinds.add(e.type); else if (e.k === 'maudit') kinds.add(e.k);
        s.players.forEach((_, p) => { const w = viewFor({ ...r.state, scouting: [] }, p), a = v[p].owner.slice(), b = v[p].armies.slice(); for (const e of r.seen[p]) for (const [t, q, n] of e.patch) { a[t] = q; b[t] = n; } expect(a).toEqual(w.owner); expect(b).toEqual(w.armies); });
        s = r.state;
      }
    }
    expect([...kinds].sort()).toEqual(['explosion', 'maudit', 'peste', 'poignard', 'repousse']);
  });
});

describe('Les quatorze peuples suivants', () => {
  const table = (f: any[], p: Record<string, [number, number]>, opts: Partial<Settings> = {}) => {
    const s = createGame(f.length, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete', ...opts }, f); s.cycle = f.map((_, i) => i); s.turn = 3;
    s.owner.fill(NEUTRAL); s.armies.fill(2); for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const go = (s: GameState, ...o: Partial<Orders>[]) => resolveTurn(s, s.players.map((_, p) => sanitize(s, p, { ...none, ...o[p] })));
  const front = { rennes: [0, 30], vitre: [1, 1], brest: [1, 30] } as Record<string, [number, number]>, take = { moves: [mv('rennes', 'vitre', 10)] };
  it('les Rancuniers touchent 1 renfort pour 2 territoires perdus', () => {
    const lose = (extra: Record<string, [number, number]>, moves: any[]) => { const v = viewFor(go(table(['aucun', 'rancuniers'], { ...front, ...extra }), { moves }).state, 1); return [v.gains, v.income]; };
    expect(lose({}, take.moves)).toEqual([1, 5]); expect(lose({ fougeres: [1, 1] }, [...take.moves, mv('rennes', 'fougeres', 10)])).toEqual([2, 6]);
  });
  it('les Moines gardent +2 tant qu’ils n’attaquent aucun joueur', () => {
    const s = table(['moines', 'aucun'], front); expect(viewFor(s, 0).income).toBe(7); expect(viewFor(go(s, { moves: [mv('rennes', 'fougeres', 9)] }).state, 0).income).toBe(7);
    const r = go(s, take).state; expect(viewFor(r, 0).income).toBe(5); expect(viewFor(go(r).state, 0).income).toBe(7);
  });
  it('les Pillards volent 1 renfort par joueur, pas par territoire', () => {
    const r = go(table(['pillards', 'aucun'], { ...front, fougeres: [1, 1] }), { moves: [...take.moves, mv('rennes', 'fougeres', 10)] }).state; expect(viewFor(r, 0).gains).toBe(1); expect([viewFor(r, 1).income, viewFor(r, 1).owed]).toEqual([4, 1]);
  });
  it('les Ogres touchent 1 renfort pour 10 armées de joueurs tuées, en attaque comme en défense', () => {
    const p = { rennes: [0, 40], vitre: [1, 40], brest: [1, 5] } as Record<string, [number, number]>; expect([viewFor(go(table(['ogres', 'aucun'], p), { moves: [mv('rennes', 'vitre', 20)] }).state, 0).gains, viewFor(go(table(['ogres', 'aucun'], p), {}, { moves: [mv('vitre', 'rennes', 40)] }).state, 0).gains]).toEqual([12, 28]);
    const s = table(['ogres', 'aucun'], p); s.players[0].gains = 19; expect(viewFor(s, 0).income).toBe(6);
  });
  it('les Gnomes complètent une carte avec 3 fragments', () => {
    const n = (f: string) => { const s = table([f, 'aucun'], front); s.players[0].pieces = 2; return go(s, take).state.players[0].cards.length; }; expect([n('gnomes'), n('aucun')]).toEqual([1, 0]);
  });
  it('les Druides comptent les neutres voisins, joueur déguisé compris', () => {
    const s = table(['druides', 'aucun', 'changelins'], { brest: [1, 5] }), T = map.territories, own = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => k * 3).filter((t) => t !== at('brest')); for (const t of own) s.owner[t] = 0;
    const near = () => T.filter((x, t) => s.owner[t] === NEUTRAL && x.adj.some((a) => own.includes(a))).length, n = near(); expect(n).toBeGreaterThan(8); const before = viewFor(s, 0).income;
    const t = T.findIndex((x, t) => s.owner[t] === NEUTRAL && x.adj.some((a) => own.includes(a))); s.owner[t] = 2; expect(viewFor(s, 0).income).toBe(before); s.owner[t] = 1; expect(viewFor(s, 0).income).toBeLessThanOrEqual(before);
  });
  it('les Gobelins tirent leur attaque entre 0,5 et 0,9', () => {
    const got = new Set<number>(); for (let k = 0; k < 200; k++) { const s = table(['gobelins', 'aucun'], { rennes: [0, 40], vitre: [1, 40], brest: [1, 5] }); s.rng = k * 7919; got.add(40 - go(s, { moves: [mv('rennes', 'vitre', 10)] }).state.armies[at('vitre')]); } expect([...got].sort()).toEqual([5, 6, 7, 8, 9]);
  });
  it('les Elfes bougent avant tout le monde, même avec leurs derniers ordres', () => {
    const run2 = (f: string) => go(table(['aucun', f], { rennes: [0, 30], vitre: [1, 20], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', 30)] }, { moves: [mv('brest', 'lesneven', 1), mv('vitre', 'rennes', 20)] }).all.filter((e) => e.k === 'move').map((e) => (e as any).p);
    expect(run2('elfes')).toEqual([1, 1, 0]); expect(run2('aucun')[0]).toBe(0);
  });
  it('les Trolls récupèrent un tiers de leurs pertes s’ils tiennent', () => {
    const left = (f: string) => go(table(['aucun', f], { rennes: [0, 40], vitre: [1, 40], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', 20)] }).state.armies[at('vitre')]; expect([left('aucun'), left('trolls')]).toEqual([28, 32]);
  });
  it('les armées qui prennent un territoire aux Araignées y restent bloquées un tour, pas les renforts', () => {
    const r = go(table(['aucun', 'araignees'], front), take).state, t = at('vitre'), n = r.armies[t]; expect(viewFor(r, 0).stuck).toEqual([{ t, n }]); expect(viewFor(r, 1).stuck).toBeUndefined();
    const next = go(r, { deploy: [{ t, n: 3 }], moves: [mv('vitre', 'rennes', 99)] }).state; expect(next.armies[t]).toBe(n); expect(next.stuck).toBeUndefined(); expect(go(next, { moves: [mv('vitre', 'rennes', 99)] }).state.armies[t]).toBe(0);
  });
  it('les Paladins défendent à 0,9 dans une zone complète, 0,6 ailleurs', () => {
    const lost = (whole: boolean) => { const s = table(['aucun', 'paladins'], { rennes: [0, 40], vitre: [1, 20], brest: [1, 5] }), R = map.regions[map.territories[at('vitre')].region]; if (whole) for (const t of R.members) s.owner[t] = 1; const src = map.territories[at('vitre')].adj.find((t) => !R.members.includes(t))!; s.owner[src] = 0; s.armies[src] = 40; return 40 - go(s, { moves: [{ from: src, to: at('vitre'), n: 20 }] }).state.armies[src]; };
    expect([lost(true), lost(false)]).toEqual([18, 12]);
  });
  it('les Spectres voient toujours ce qu’ils ont perdu, et ne sont pas proposés sans brouillard', () => {
    const p = { rennes: [0, 30], vitre: [1, 1], fougeres: [2, 9], brest: [1, 5] } as Record<string, [number, number]>, see = (f: string) => { const s = go(table(['aucun', f, 'aucun'], p), take).state; for (const a of map.territories[at('vitre')].adj) if (s.owner[a] === 1) s.owner[a] = NEUTRAL; return viewFor(s, 1).armies[at('vitre')]; };
    expect([see('spectres'), see('aucun')]).toEqual([10 - 1, null]); expect(offered({ ...DEFAULTS, fog: 'aucun' })).not.toContain('spectres'); expect(offered({ ...DEFAULTS, fog: 'leger' })).toContain('spectres');
  });
  it('les Assassins frappent le voisin le mieux gardé, les Pestiférés tous ceux de 10 armées et plus', () => {
    const p = { rennes: [0, 5], vitre: [1, 12], fougeres: [1, 10], brest: [1, 50] } as Record<string, [number, number]>, a = go(table(['assassins', 'aucun'], p)), b = go(table(['pestiferes', 'aucun'], p)), n = (r: typeof a) => ['vitre', 'fougeres', 'brest'].map((k) => r.state.armies[at(k)]);
    expect(n(a)).toEqual([11, 10, 50]); expect(n(b)).toEqual([11, 9, 50]); expect(a.seen[1].some((e) => e.k === 'effet' && e.type === 'poignard')).toBe(true);
  });
});

describe('Les douze peuples du troisième lot', () => {
  const table = (f: any[], p: Record<string, [number, number]>, opts: Partial<Settings> = {}) => {
    const s = createGame(f.length, 1, { mapId: 'bretagne', order: 'cyclique', factions: true, mode: 'conquete', ...opts }, f); s.cycle = f.map((_, i) => i); s.turn = 3;
    s.owner.fill(NEUTRAL); s.armies.fill(2); for (const [k, [o, a]] of Object.entries(p)) { s.owner[at(k)] = o; s.armies[at(k)] = a; } return s;
  };
  const go = (s: GameState, ...o: Partial<Orders>[]) => resolveTurn(s, s.players.map((_, p) => sanitize(s, p, { ...none, ...o[p] })));
  const NEW = ['espions', 'illusionnistes', 'champion', 'duellistes', 'elfesnoirs', 'geants', 'vautours', 'fees', 'precheurs', 'squelettes', 'pandas', 'pelerins'] as const;
  const near = (k: string) => map.territories[at(k)].adj;
  it('Illusionnistes : le mensonge s’ajoute au Leurre, mais une Embuscade paraît vide', () => {
    const s = table(['illusionnistes', 'aucun'], { rennes: [0, 6], vitre: [1, 9] }), R = at('rennes'); s.players[0].veil = 1;
    const lie = viewFor(s, 1).armies[R]! - 6; expect(lie).toBeGreaterThanOrEqual(0); expect(lie).toBeLessThanOrEqual(4);
    s.lures = [{ p: 0, t: R, n: 5, until: 9 }]; expect(viewFor(s, 1).armies[R]).toBe(11 + lie); expect(viewFor(s, 0).armies[R]).toBe(6);
    s.lures = [{ p: 0, t: R, n: 0, until: 9, zero: true }]; expect(viewFor(s, 1).armies[R]).toBe(0);
  });
  it('Vautours : un Leurre ne protège pas un territoire vide, et disparaît avec lui', () => {
    const s = table(['vautours', 'aucun'], { rennes: [0, 6], vitre: [1, 0], brest: [1, 5] }), V = at('vitre'); s.lures = [{ p: 1, t: V, n: 5, until: 9 }];
    const r = go(s).state; expect(r.owner[V]).toBe(0); expect(r.lures).toBeUndefined();
  });
  it('sont proposés aux joueurs', () => { for (const f of NEW) { expect(FACTIONS[f].desc.length).toBeGreaterThan(20); expect(PLAYABLE).toContain(f); } });
  it('les Espions partagent la vue du joueur seul en tête', () => {
    const s = table(['espions', 'aucun', 'aucun'], { rennes: [0, 5], brest: [1, 7], lesneven: [1, 3], vannes: [2, 9] }); expect(viewFor(s, 0).armies[at('brest')]).toBe(7); expect(viewFor(s, 0).owner[at('vannes')]).toBe(-2);
    s.owner[at('lesneven')] = NEUTRAL; expect(viewFor(s, 0).armies[at('brest')]).toBeNull();
  });
  it('les Illusionnistes affichent 0 à 4 armées de trop, le même mensonge tout le tour, et se voient vrais', () => {
    let s = table(['illusionnistes', 'aucun'], { rennes: [0, 9], vitre: [1, 9] }); const seen = new Set<number>();
    for (let k = 0; k < 60; k++) { s = go(s).state; const n = viewFor(s, 1).armies[at('rennes')]!; expect(viewFor(s, 1).armies[at('rennes')]).toBe(n); seen.add(n); expect(viewFor(s, 0).armies[at('rennes')]).toBe(9); } expect([...seen].sort((a, b) => a - b)).toEqual([9, 10, 11, 12, 13]);
  });
  it('le Champion attaque à 0,8 depuis son territoire le mieux garni, à 0,5 ailleurs', () => {
    const dead = (n: number) => 40 - go(table(['champion', 'aucun'], { rennes: [0, 20], vitre: [1, 40], brest: [0, n], lesneven: [1, 5] }), { moves: [mv('rennes', 'vitre', 10)] }).state.armies[at('vitre')]; expect([dead(5), dead(30)]).toEqual([8, 5]);
  });
  it('les Duellistes attaquent à 0,8 un joueur qui a plus d’armées qu’eux, sinon à 0,5', () => {
    const s = (n: number) => table(['duellistes', 'aucun'], { rennes: [0, 20], vitre: [1, 15], brest: [1, n] }), left = (n: number) => 15 - go(s(n), { moves: [mv('rennes', 'vitre', 10)] }).state.armies[at('vitre')];
    expect([left(20), left(1)]).toEqual([8, 5]); expect([viewFor(s(20), 0).crown, viewFor(s(1), 0).crown]).toEqual([[1], []]);
  });
  it('les Elfes noirs tuent 3 armées à toute attaque de 12 ou plus', () => {
    const lost = (n: number) => { const e = go(table(['aucun', 'elfesnoirs'], { rennes: [0, 40], vitre: [1, 10], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', n)] }).all.find((x) => x.k === 'move') as any; return [e.lostA, e.lostD]; }, big = FACTIONS.elfesnoirs.thicket!;
    expect(lost(big - 1)).toEqual([7, Math.round((big - 1) * 0.6)]); expect(lost(big)).toEqual([10, Math.round((big - 3) * 0.6)]);
  });
  it('une attaque de moins de 4 armées échoue contre les Géants, même sur un territoire vide', () => {
    const own = (n: number) => go(table(['aucun', 'geants'], { rennes: [0, 40], vitre: [1, 0], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', n)] }).state.owner[at('vitre')]; expect([own(3), own(4)]).toEqual([1, 0]);
  });
  it('un seul territoire adverse laissé vide rejoint les Vautours, jamais celui d’un joueur déguisé', () => {
    const p = { rennes: [0, 5], vitre: [1, 0], fougeres: [1, 0], brest: [1, 5] } as Record<string, [number, number]>, count = (s: GameState) => s.owner.filter((o) => o === 0).length;
    const r = go(table(['vautours', 'aucun'], p)); expect(count(r.state)).toBe(2); expect(r.seen[1].some((e) => e.k === 'effet' && e.type === 'vautour')).toBe(true); expect(count(go(table(['vautours', 'changelins'], p)).state)).toBe(1);
  });
  it('la Reine des Fées s’installe au mieux gardé, se voit de tous, rapporte 3 et ne revient pas', () => {
    const s = go(table(['fees', 'aucun'], { rennes: [0, 9], brest: [0, 3], vannes: [1, 30] })).state, q = at('rennes'); expect(viewFor(s, 1).players[0].queen).toBe(q); expect(viewFor(s, 1).armies[q]).toBe(9); expect(viewFor(s, 0).income).toBe(8);
    s.owner[near('rennes')[0]] = 1; s.armies[near('rennes')[0]] = 40; const r = resolveTurn(s, [null, { ...none, moves: [{ from: near('rennes')[0], to: q, n: 40 }] }]); expect(r.state.players[0].queen).toBe(-1); expect(r.seen[1].some((e) => e.k === 'effet' && e.type === 'reine')).toBe(true);
    r.state.owner[q] = 0; expect(viewFor(r.state, 0).income).toBe(5);
  });
  it('un neutre qui touche 4 territoires des Prêcheurs les rejoint, un seul par tour, pas ceux des coffres', () => {
    const t = map.territories.findIndex((x) => x.adj.length >= 4), s = table(['precheurs', 'aucun'], {}), pick = map.territories[t].adj.slice(0, 4); s.owner[map.territories.findIndex((x, i) => i !== t && !pick.includes(i) && !x.adj.includes(t))] = 1; for (const a of pick.slice(0, 3)) s.owner[a] = 0;
    const joined = (x: GameState) => go(x).state.owner.filter((o) => o === 0).length; expect(joined(s)).toBe(3); s.owner[pick[3]] = 0; expect(joined(s)).toBe(5); const c = structuredClone(s); c.creeps = [t]; expect(go(c).state.owner[t]).toBe(NEUTRAL);
  });
  it('chaque territoire des Squelettes se rapproche de 1', () => {
    const r = go(table(['squelettes', 'aucun'], { rennes: [0, 0], vitre: [0, 1], brest: [0, 8], vannes: [1, 8] })).state; expect(['rennes', 'vitre', 'brest', 'vannes'].map((k) => r.armies[at(k)])).toEqual([1, 1, 7, 8]);
  });
  it('les Pandas passent après tout le monde', () => {
    const first = (f: string) => (go(table([f, 'aucun'], { rennes: [0, 30], vitre: [1, 20], brest: [1, 5] }), { moves: [mv('rennes', 'vitre', 10)] }, { moves: [mv('brest', 'lesneven', 1), mv('vitre', 'rennes', 5)] }).all.filter((e) => e.k === 'move').map((e) => (e as any).p)); expect(first('pandas')).toEqual([1, 1, 0]); expect(first('aucun')[0]).toBe(0);
  });
  it('les Pèlerins comptent les zones où ils ont un pied', () => {
    const s = table(['pelerins', 'aucun'], { vannes: [1, 5] }), every = Math.round(1 / FACTIONS.pelerins.pilgrim!); let zones = 0; for (const R of map.regions) if (zones < every && R.members.length > 1 && !R.members.includes(at('vannes'))) { if (zones === every - 1) expect(viewFor(s, 0).income).toBe(5); s.owner[R.members[0]] = 0; zones++; } expect(zones).toBe(every); expect(viewFor(s, 0).income).toBe(6);
  });
});
