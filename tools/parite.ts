// Banc de parité : prouve que le moteur Rust (sim/) applique exactement les règles et l'IA du jeu.
// npm run parite [-- durée relative, 1 par défaut]
//  1. des situations tirées au hasard, tous peuples, modes, cartes, brouillards et réglages, comparées champ par champ ;
//  2. des parties complètes entre IA, comparées tour par tour ;
//  3. aucune ligne des règles TypeScript ne doit rester inutilisée pendant ces essais : une règle nouvelle que rien n'exerce fait échouer aussi.
import inspector from 'node:inspector';
import fs from 'node:fs';
import { CARD_TYPES, NEUTRAL, chestOverride, FACTIONS, GAME_MODES, MAPS, chooseFaction, createGame, nextRandom, resolveTurn, round, sanitize, viewFor, type FactionDef, type FactionId, type FogMode, type GameState, type MapDef, type Orders, type Settings, type SiteDef } from '../src/engine/engine';
import { newMemory } from '../src/ai/memory';
import { GENE_KEYS, botOrders, chooseMissing, type Genome } from '../src/ai/bot';
import { exp, log, pow } from '../src/ai/calc';
import { genomeFor } from '../src/ai/genomes';
import { playGame } from '../src/ai/play';
import { outlook, thinkOrders, type Budget } from '../src/ai/think';
import { RustEngine, difference, playAsk, type Job } from './moteur';
import { RACES, registerRaces } from './races';

const SCALE = +(process.argv[2] ?? 1), seedOf = { rng: 20261228 }, rand = () => nextRandom(seedOf);
const int = (n: number) => Math.floor(rand() * n), pick = <T>(a: readonly T[]): T => a[int(a.length)], maybe = (p: number) => rand() < p;
const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** Un pouvoir pris au hasard pour chaque champ connu : les peuples inventés mélangent des pouvoirs qu'aucun vrai peuple ne réunit. */
const POWER: { [K in keyof Omit<FactionDef, 'name' | 'desc' | 'lore'>]-?: () => FactionDef[K] } = {
  hidden: () => true, twice: () => true, attack: () => 0.3 + int(9) / 10, defense: () => 0.2 + int(9) / 10, income: () => int(7) - 3,
  wild: () => 0.3 + int(9) / 10, wildDefense: () => int(11) / 10, steady: () => 0.5 + int(6) / 10, perGain: () => 0.5 + int(6) / 2, feast: () => 1 + int(4),
  regicide: () => 0.5 + int(6) / 10, small: () => ({ under: 3 + int(12), income: 1 + int(4) }), disguise: () => true, rebirth: () => 1 + int(12), berserk: () => 0.2 + int(8) / 10, blast: () => 1 + int(3), regrow: () => 1 + int(2), heads: () => 1 + int(2), curse: () => 1 + int(4), leech: () => 0.25 + int(4) / 4, guild: () => 1 + int(3), mire: () => true, grudge: () => (1 + int(4)) / 2, peace: () => 1 + int(3), plunder: () => 1 + int(2), gore: () => 2 + int(9), shards: () => 1 + int(4), grove: () => 2 + int(5),
  spy: () => true, bluff: () => 1 + int(5), champion: () => 0.5 + int(6) / 10, duel: () => 0.5 + int(6) / 10, thorn: () => 1 + int(3), thicket: () => 2 + int(6), wall: () => 2 + int(5), scavenge: () => pick([1, 2, 99]), queen: () => 1 + int(5), convert: () => 1 + int(4), flock: () => 1 + int(2), tend: () => int(4), last: () => true, pilgrim: () => (1 + int(4)) / 4,
  dice: () => [0.1 + int(5) / 10, 0.6 + int(6) / 10], first: () => true, mend: () => 0.25 + int(4) / 4, web: () => true, oath: () => 0.5 + int(6) / 10, haunt: () => true, stab: () => 1 + int(3), plague: () => 3 + int(6), noZones: () => true, flying: () => true, guard: () => true,
};
const known = Object.keys(POWER) as (keyof typeof POWER)[], official = Object.keys(FACTIONS) as FactionId[];
for (const [id, f] of Object.entries({ ...FACTIONS, ...RACES })) for (const k of Object.keys(f)) if (!known.includes(k as any) && !['name', 'desc', 'lore'].includes(k))
  throw new Error(`Le pouvoir « ${k} » (${id}) est nouveau : l'écrire dans sim/src (data.rs puis engine.rs) et l'ajouter à POWER dans tools/parite.ts. Voir docs/moteur-rust.md.`);
registerRaces(Object.fromEntries(Array.from({ length: 60 }, (_, i) => {
  const f: any = { name: 'Essai ' + i, desc: '', ...[{ rebirth: 5, disguise: true }, { disguise: true, twice: true, hidden: true }, { flying: true, guard: true, perGain: 2 }, { rebirth: 3, hidden: true }][i] }; for (let k = 1 + int(4); k > 0; k--) { const p = pick(known); f[p] = POWER[p](); } return ['essai' + i, f];
})));
/** Petites cartes inventées, pour que les situations rares le soient moins. Assez grandes pour cinq joueurs et leurs missions. */
for (let k = 0; k < 6; k++) {
  const n = 48, adj = Array.from({ length: n }, () => new Set<number>()), link = (a: number, b: number) => { adj[a].add(b); adj[b].add(a); };
  for (let t = 1; t < n; t++) link(t, Math.max(0, t - 1 - int(4))); for (let i = 0; i < 40; i++) { const a = int(n), b = Math.min(n - 1, a + 1 + int(8)); if (a !== b) link(a, b); }
  const hills = [int(n)]; while (hills.length < 3) { const h = int(n); if (!hills.includes(h)) hills.push(h); }
  // Des monuments aux effets mélangés, parfois sur une colline.
  const sites = new Map(Array.from({ length: k % 2 ? 8 : 0 }, (): [number, SiteDef] => [int(n), { name: '', kind: 'merveille', neutral: 1 + int(5), text: '', pic: '', ...(maybe(0.6) ? { income: 1 + int(2) } : {}), ...(maybe(0.5) ? { defense: 0.5 + int(7) / 10 } : {}), ...(maybe(0.5) ? { sight: 2 + int(2) } : {}) }]));
  const zone = Array.from({ length: n }, (_, t) => (t < 16 ? t : int(16))), id = 'mini' + k;
  MAPS[id] = { id, name: id, bbox: [], hills, seaLinks: [], territories: adj.map((a, t) => ({ id: 't' + t, name: '', sci: '', region: zone[t], x: 0, y: 0, r: 0, d: '', adj: [...a], neutral: sites.get(t)?.neutral ?? (hills.includes(t) ? 5 : 1 + int(3)), hill: hills.includes(t), ...(sites.has(t) ? { site: sites.get(t) } : {}) })),
    regions: Array.from({ length: 16 }, (_, z) => ({ id: 'z' + z, name: '', sci: '', value: 1 + int(4), members: zone.flatMap((x, t) => (x === z ? [t] : [])), x: 0, y: 0, d: '' })) } satisfies MapDef;
}
const everyone = Object.keys(FACTIONS) as FactionId[], maps = Object.keys(MAPS), minis = maps.filter((m) => m.startsWith('mini')), real = maps.filter((m) => !minis.includes(m)), fogs: FogMode[] = ['normal', 'leger', 'aucun'];

const settings = (i: number, small = 0.5): Partial<Settings> => ({
  mode: GAME_MODES[i % GAME_MODES.length], mapId: maybe(small) ? pick(minis) : real[i % real.length], fog: maybe(0.6) ? 'normal' : pick(fogs), creep: maybe(0.6), factions: maybe(0.85),
  ...(maybe(0.4) ? { order: 'cyclique' as const } : {}), ...(maybe(0.25) ? { guard: true } : {}), ...(maybe(0.2) ? { attack: 0.3 + int(8) / 10, defense: 0.3 + int(8) / 10 } : {}),
  ...(maybe(0.2) ? { baseIncome: int(10), startArmies: 1 + int(9), piecesPerCard: 1 + int(5), reinforceValue: 1 + int(9), hillIncome: int(6) - 3 } : {}),
  ...(maybe(0.1) ? { chest: Object.fromEntries(CARD_TYPES.map((c) => [c, int(3) + (c === 'renfort' ? 1 : 0)])) as Settings['chest'] } : {}),
});
const people = (n: number, i: number) => (i % 9 === 8 ? Array.from({ length: n }, () => everyone[int(everyone.length)]).fill(pick(everyone), 1) : i % 9 === 7 ? Array<FactionId>(n).fill(pick(everyone.filter((f) => FACTIONS[f].disguise))) : Array.from({ length: n }, (_, k) => (k ? (maybe(0.5) ? pick(everyone) : pick(official)) : everyone[i % everyone.length])));

/** Bouscule un état pour atteindre vite des situations rares : cartes en main, joueurs presque éliminés, missions et collines presque prises, renaissances. */
function shake(s: GameState) {
  const n = s.owner.length, P = s.players.length, T = MAPS[s.settings.mapId].territories, spread = maybe(0.5);
  if (maybe(0.5)) for (let t = 0; t < n; t++) if (maybe(0.6)) { let o = int(P + 1) - 1; if (spread) { const a = s.owner[pick(T[t].adj)]; if (a >= 0) o = a; } if (o < 0 || s.players[o].alive) { s.owner[t] = o; s.armies[t] = int(maybe(0.1) ? 40 : 8); if (o >= 0 && s.creeps?.includes(t)) s.creeps = s.creeps.filter((x) => x !== t); } }
  if (maybe(0.25)) { const p = int(P); let left = 1 + int(2); s.owner.forEach((o, t) => { if (o === p && left-- <= 0) s.owner[t] = maybe(0.7) ? (p + 1) % P : -1; }); }
  if (maybe(0.2)) { const goals = s.players[0].mission ?? MAPS[s.settings.mapId].hills, first = int(P), two = !!s.players[0].mission && maybe(0.4); for (const p of two ? [first, (first + 1) % P] : [first]) if (s.players[p].alive) for (const t of s.players[p].mission ?? goals) if (maybe(0.9)) { s.owner[t] = p; s.armies[t] = 9; } }
  s.players.forEach((q, p) => { // au bord de l'élimination ou de la renaissance, avec parfois des traces de déguisement
    const f = FACTIONS[q.faction]; if (!q.alive || !(f.rebirth || f.disguise) || maybe(0.5)) return;
    if (f.disguise && !q.bare) for (let k = int(4); k > 0; k--) { const t = int(n); if (s.owner[t] === -1) (s.decoy ??= {})[t] = { n: int(5), who: [p] }; }
    let last = -1; s.owner.forEach((o, t) => { if (o === p) { if (last < 0) { last = t; s.armies[t] = int(2); } else s.owner[t] = -1; } });
    if (last >= 0 && maybe(0.6)) { const foe = (p + 1) % P; if (s.players[foe].alive) for (const a of T[last].adj) { s.owner[a] = foe; s.armies[a] = 5 + int(9); } }
  });
  if (maybe(0.3)) { const old = new Set(s.lures?.map((l) => l.t)), more = s.owner.flatMap((o, t) => (o >= 0 && s.players[o].alive && !old.has(t) && maybe(0.15) ? [{ p: o, t, ...(maybe(0.3) ? { n: 0, zero: true, until: s.turn + 999 } : { n: 1 + int(12), until: s.turn + int(4) }) }] : [])); if (more.length) s.lures = [...(s.lures ?? []), ...more]; for (const l of more) if (l.n && maybe(0.4)) { s.armies[l.t] = 0; l.n = 1; } } // un leurre d'une seule armée sur un territoire vide : le premier mort l'efface
  if (maybe(0.2)) for (const p of s.players) if (p.alive && maybe(0.5)) p.debt = 1 + int(15);
  if (maybe(0.2)) for (const p of s.players) if (p.alive && maybe(0.5)) p.credit = Array.from({ length: 1 + int(3) }, () => ({ turn: s.turn + int(3), n: 1 + int(10), from: maybe(0.5) ? 'placement' : 'assurance' }));
  if (maybe(0.2)) for (const p of s.players) if (p.alive && maybe(0.5)) p.potato = 1 + int(2);
  if (maybe(0.2)) { const old = new Set(s.fuses?.map((f) => f.t)); for (let k = 1 + int(8); k > 0; k--) { const t = int(n); if (!old.has(t)) { old.add(t); (s.fuses ??= []).push({ t, until: s.turn + int(3) }); } } }
  if (maybe(0.03)) { const p = int(P); s.owner.forEach((o, t) => { if (o < 0) s.owner[t] = p; }); }
  s.players.forEach((p, i) => { if (!p.alive) return; if (!s.owner.includes(i)) s.owner[int(n)] = i; while (maybe(0.55) && p.cards.length < 6) p.cards.push({ id: p.cards.reduce((a, c) => Math.max(a, c.id), 0) + 1, type: pick(CARD_TYPES), from: 'coffre', turn: s.turn }); });
}
const JUNK: unknown[] = [null, undefined, -1, 1.5, 1e9, '3', true, {}, [], 0];
/** Des ordres qu'un joueur, un bogue ou un tricheur pourrait envoyer. */
function wild(s: GameState, p: number): any {
  const T = MAPS[s.settings.mapId].territories, n = T.length, own = s.owner.flatMap((o, t) => (o === p ? [t] : [])), bad = (v: unknown) => (maybe(0.02) ? pick(JUNK) : v);
  const spot = () => (own.length && maybe(0.7) ? pick(own) : int(n)), foe = () => { const t = own.length ? pick(own) : int(n); return pick(T[t].adj); };
  if (maybe(0.01)) return pick(JUNK);
  const cards = s.players[p].cards.filter(() => maybe(0.7)).map((c) => ({ id: bad(c.id), target: bad(c.type === 'bombe' ? foe() : c.type === 'colons' || c.type === 'retard' ? int(n) : spot()), ...(maybe(0.9) ? { target2: bad(spot()) } : {}) }));
  const deploy = Array.from({ length: int(5) }, () => ({ t: bad(spot()), n: bad(1 + int(4)) }));
  const moves: any[] = []; let from = spot();
  for (let k = int(25); k > 0; k--) { const to = maybe(0.95) ? pick(T[from].adj) : spot(); moves.push({ from: bad(from), to: bad(to), n: bad(1 + int(maybe(0.3) ? 30 : 6)) }); from = maybe(0.3) ? to : spot(); }
  return { cards: maybe(0.02) ? pick(JUNK) : maybe(0.1) ? [...cards, ...cards] : cards, deploy, moves: maybe(0.02) ? [...moves, pick(JUNK)] : moves };
}

const checks: { ask: object; want: unknown; what: string; read?: (r: any) => unknown }[] = [];
const expectSame = (what: string, ask: object, want: unknown, read?: (r: any) => unknown) => checks.push({ what, ask, want: copy(want), read });
const label = (s: GameState) => `carte ${s.settings.mapId}, mode ${s.settings.mode}, brouillard ${s.settings.fog}, tour ${s.turn}, peuples ${s.players.map((p) => p.faction).join('/')}`;

function numbers() {
  const N = 20000, x = Array.from({ length: N }, () => rand() * (maybe(0.5) ? 2 : 500) + 1e-9), y = Array.from({ length: N }, () => (rand() - 0.7) * (maybe(0.5) ? 3 : 60));
  x.push(0, 0, 1); y.length = N; y.push(0, 2, 7, 0.5, -0.5, 1.5, 0, 0.49999999999999994, -800, 800); while (x.length < y.length) x.push(1 + rand());
  expectSame('fonctions de calcul', { op: 'calc', x, y }, x.map((a, i) => [log(a), exp(y[i]), pow(a, y[i]), Math.round(y[i]), round(y[i])]));
}
function situations(N: number) {
  for (let i = 0; i < N; i++) {
    const count = 2 + int(4), opts = settings(i, 0.7), seed = int(2 ** 31) - 2 ** 30, given = maybe(0.75) ? people(count, i) : undefined, slots = maybe(0.2) ? Array.from({ length: count }, (_, k) => (k + i) % count) : undefined;
    let s = createGame(count, seed, opts, given, slots);
    expectSame(`distribution, ${label(s)}`, { op: 'create', count, seed, settings: s.settings, factions: given, slots }, s);
    s = copy(s); if (maybe(0.5)) { s.players.forEach((_, p) => { if (maybe(0.5)) chooseFaction(s, p, pick(s.players[p].offer ?? ['aucun'])); }); } chooseMissing(s, rand);
    for (let k = 0; k < 6 && s.winner === null; k++) {
      if (maybe(0.5)) shake(s);
      s = copy(s); const at = label(s), g = genomeFor(s.settings.mode);
      s.players.forEach((_, p) => { if (maybe(0.4)) expectSame(`vue du joueur ${p}, ${at}`, { op: 'view', state: s, p }, viewFor(s, p)); });
      if (maybe(0.2) && s.players.every((q) => !q.alive || !q.mission || q.mission.length)) expectSame(`chances de victoire, ${at}`, { op: 'outlook', state: s }, s.players.map((_, p) => outlook(s, p)));
      const orders: (Orders | null)[] = s.players.map((q, p) => {
        if (maybe(0.03)) return null;
        const raw = q.alive && maybe(0.4) ? botOrders(viewFor(s, p), g, rand) : wild(s, p), o = sanitize(s, p, raw);
        expectSame(`ordres légaux du joueur ${p}, ${at}`, { op: 'sanitize', state: s, p, raw: raw ?? null }, o); return o;
      });
      const next = resolveTurn(s, orders, maybe(0.1)).state;
      expectSame(`résolution, ${at}`, { op: 'resolve', state: s, orders }, next); s = copy(next);
    }
    if (s.winner !== null) s.players.forEach((_, p) => expectSame(`vue finale du joueur ${p}, ${label(s)}`, { op: 'view', state: s, p }, viewFor(s, p)));
  }
}
/** Réflexion suivie sur quelques tours, prise en cours de partie : compare les ordres, la mémoire et tous les mondes imaginés. */
function minds(N: number) {
  for (let i = 0; i < N; i++) {
    const count = 2 + int(4), g = genomeFor(GAME_MODES[i % 3]); let s = createGame(count, int(2 ** 31), settings(i, 0.85), maybe(0.9) ? people(count, i) : undefined); chooseMissing(s, rand);
    const states: GameState[] = [], first = maybe(0.3) ? 1 : 2 + int(16); s.turn = first;
    if (first > 1) { shake(s); shake(s); }
    for (let k = 1 + int(4); k > 0 && s.winner === null; k--) {
      s = copy(s); states.push(s); if (maybe(0.1)) continue; // le même tour revu
      s = resolveTurn(s, s.players.map((q, p) => (q.alive ? sanitize(s, p, botOrders(viewFor(s, p), g, rand)) : null)), false).state; if (maybe(0.15)) shake(s); if (maybe(0.3)) s.turn += 1 + int(2); // tour manqué : la mémoire doit tout réimaginer
    }
    if (maybe(0.1) && count > 2) for (const x of states) { x.players[0] = { ...x.players[0], alive: false, out: 1, cards: [] }; x.owner = x.owner.map((o) => (o === 0 ? NEUTRAL : o)); }
    if (maybe(0.2) && states.length > 1) { const x = states[states.length - 1]; x.owner = x.owner.map((o, t) => (o >= 0 && maybe(0.2) && x.owner.some((q, u) => q === o && u !== t) ? NEUTRAL : o)); } // territoires rasés hors de vue
    const p = maybe(0.15) ? int(count) : pick(states[0].players.flatMap((q, i) => (q.alive ? [i] : []))), seed = int(2 ** 31), brain: Budget = { plans: 1 + int(12), worlds: 1, depth: 1 + int(3), edits: maybe(0.5) ? 5 : 0 }, base = maybe(0.3) ? jitter(g) : g;
    const r = { rng: seed }, rnd = () => nextRandom(r), m = newMemory(viewFor(states[0], p));
    const want = states.map((x) => { const v = viewFor(x, p), reflex = botOrders(v, base, rnd), orders = thinkOrders(v, brain, rnd, m, base); return copy({ reflex, orders, owner: m.owner, armies: m.armies, seen: m.seen, plan: m.plan ?? null, worlds: m.worlds ?? [] }); });
    expectSame(`réflexion du joueur ${p}, ${label(states[0])}`, { op: 'mind', states, p, seed, brain, genome: GENE_KEYS.map((k) => base[k]) }, want);
  }
}
/** Rejoue une partie en TypeScript et la compare tour par tour. */
function game(what: string, j: Job) {
  chestOverride.table = j.loot ?? null;
  const steps: unknown[] = [], r = playGame(j.genomes, j.seed, j.opts, j.factions, j.slots, j.cap, j.brains, j.settled, (orders, state) => steps.push(copy({ orders, state })));
  chestOverride.table = null;
  expectSame(what, playAsk(j, true), { steps, orders: r.orders, turns: r.turns, income5: r.incomeAt5, hillsAt: r.hillsAt, odds: j.genomes.map((_, p) => outlook(r.state, p)) }, ({ steps, orders, turns, income5, hillsAt, odds }) => ({ steps, orders, turns, income5, hillsAt, odds }));
}
const jitter = (g: Genome) => Object.fromEntries(GENE_KEYS.map((k) => [k, g[k] * (0.5 + rand() * 1.5)])) as Genome;
function games(N: number, brain: () => Budget | null, cap: number, kind: string, small?: number) {
  for (let i = 0; i < N; i++) {
    const count = 2 + int(4), opts = settings(i, small), g = genomeFor(opts.mode!), factions = maybe(0.85) ? people(count, i) : undefined;
    game(`partie ${kind} n° ${i}, carte ${opts.mapId}, mode ${opts.mode}, peuples ${factions?.join('/') ?? 'au choix'}`, { genomes: Array.from({ length: count }, () => (maybe(0.3) ? jitter(g) : g)), seed: int(2 ** 31), opts, factions, cap, loot: maybe(0.2) ? Array.from({ length: count }, () => (maybe(0.8) ? pick(CARD_TYPES) : null)) : undefined, brains: Array.from({ length: count }, brain), settled: maybe(0.5) ? 0.9 : 2 });
  }
}

/** Morceaux que les essais n'ont pas à atteindre : fonctions sans effet sur les règles, et extraits impossibles à atteindre en simulation. Chaque exception est justifiée. */
const FREE_FUNCTIONS = ['emit' /* journal montré aux joueurs */, 'isMap', 'isMode'];
const FREE: [extrait: string, raison: string][] = [
  ['throw new Error', 'erreur de programmation'],
  ['hillIncome ?? DEFAULTS', 'parties enregistrées avant ce réglage'], ['chest[c] ?? DEFAULTS', 'parties enregistrées avant ces cartes'], ['?.cards ?? []', 'spectateur'], ['x.mission ?? []', 'tous les joueurs ont une mission, ou aucun'],
  ['return "renfort";', 'seulement si un arrondi épuise le tirage du coffre'],
  ['Date.now() - start > b.limit', 'limite de durée, absente des simulations'],
  ['if (b < 0) continue;', 'aucun front : le joueur possède toute la carte, la partie est finie'],
  ['others.length)] : NEUTRAL', 'plus aucun adversaire : la partie est finie'], ['foes.length)] : NEUTRAL', 'plus aucun adversaire : la partie est finie'], ['s.creeps ?? []', 'une vue porte toujours la liste des coffres'],
  ['sanitize(w, i, m.orders) : null', 'les mondes n’existent qu’après un premier ordre'], ['/ l.length) : null', 'les mondes suivis respectent toujours ce qui est visible'],
  ['if (!pool.length) return;', 'renaissance impossible : ni neutre, ni territoire hors colline chez un joueur en tête, donc tous les autres déguisés'],
  ['a.deploy[0] ?? b.deploy[0]', 'un plan dépense toujours tout ce qu’il peut'], ['(a, c) => c.sum > a.sum ? c : a', 'il ne reste qu’un plan à la fin du tri'],
];
let reached: Uint8Array | null = null, source = '';
const session = new inspector.Session(); session.connect();
const post = <T>(m: string, p?: object) => new Promise<T>((ok, no) => (session as any).post(m, p, (e: Error | null, r: T) => (e ? no(e) : ok(r))));
/** Ajoute à `reached` les caractères du code exécutés depuis le dernier relevé, puis renvoie les morceaux de règles jamais atteints. */
async function uncovered(): Promise<string[]> {
  const { result } = await post<{ result: inspector.Profiler.ScriptCoverage[] }>('Profiler.takePreciseCoverage'), me = result.find((r) => r.url.endsWith('/parite.mjs'));
  if (!me) return ['mesure de couverture impossible'];
  source ||= fs.readFileSync(new URL(me.url), 'utf8'); reached ??= new Uint8Array(source.length);
  const now = new Uint8Array(source.length), ranges = me.functions.flatMap((f) => f.ranges.map((r) => ({ a: r.startOffset, b: r.endOffset, hit: r.count > 0 || FREE_FUNCTIONS.includes(f.functionName) })));
  // Du plus grand au plus petit : le morceau le plus précis a le dernier mot.
  for (const r of ranges.sort((x, y) => y.b - y.a - (x.b - x.a))) now.fill(r.hit ? 1 : 0, r.a, r.b);
  for (const f of me.functions) if (FREE_FUNCTIONS.includes(f.functionName)) now.fill(1, f.ranges[0].startOffset, f.ranges[0].endOffset);
  for (let i = 0; i < now.length; i++) reached[i] |= now[i];
  const out: string[] = [], files = [...source.matchAll(/^\/\/ (\S+\.(?:ts|js|mjs|json))$/gm)];
  files.forEach((f, k) => {
    if (!/src\/(engine\/engine|ai\/(bot|memory|think|calc))\.ts$/.test(f[1])) return;
    const end = files[k + 1]?.index ?? source.length;
    for (let a = f.index; a < end; a++) if (!reached![a]) {
      let b = a; while (b < end && !reached![b]) b++;
      const text = source.slice(a, b).replace(/\s+/g, ' ').trim(), line = source.slice(source.lastIndexOf('\n', a) + 1, a).trim(), whole = `${line} ${text}`.replace(/\s+/g, ' '); a = b;
      if (text.replace(/[\s;:{}?().]/g, '').length < 2 || FREE.some(([x]) => whole.includes(x) && (text.includes(x) || !line.includes(x)))) continue;
      out.push(`${f[1]} : « ${line.slice(-160)} ⟦${text.slice(0, 160)}⟧ »`);
    }
  });
  return out;
}

await post('Profiler.enable'); await post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
const t0 = Date.now(), rust = new RustEngine(); let failed = 0, done = 0;
async function flush() {
  const list = checks.splice(0), got = await Promise.allSettled([rust.ask(list.map((c) => c.ask))]).then(([r]) => { if (r.status === 'rejected') throw r.reason; return r.value; });
  list.forEach((c, i) => { done++; const d = difference(c.want, c.read ? c.read(got[i]) : got[i]); if (d && ++failed <= 8) console.error(`✗ ${c.what}\n    ${d}`); });
}
let last = t0; const took = (what: string) => { const now = Date.now(); console.log(`  ${what} : ${((now - last) / 1000).toFixed(0)} s`); last = now; };
async function campaign(scale: number) {
  for (let k = 0; k < scale * 6; k++) { situations(60); await flush(); }
  took('situations');
  games(Math.ceil(scale * 60), () => null, 60, 'réflexe'); await flush();
  took('parties réflexes');
  for (let k = 0; k < scale * 4; k++) { minds(40); await flush(); }
  took('réflexions');
  for (let k = 0; k < scale * 2; k++) { games(5, () => (maybe(0.15) ? null : { plans: 4 + int(8), worlds: 1, depth: 1 + int(3), edits: maybe(0.5) ? 6 : 0 }), 6, 'réfléchie', 0.5); await flush(); }
  took('parties réfléchies');
}
let holes: string[] = [];
try {
  numbers(); await campaign(SCALE); holes = await uncovered();
  // Les situations rares dépendent du hasard : on insiste avant de conclure qu'une règle n'est pas éprouvée.
  for (let k = 0; k < 4 && holes.length && !failed; k++) { console.log(`  ${holes.length} morceau(x) de règle pas encore atteint(s), essais supplémentaires`); for (const h of holes) console.log('    ' + h.slice(0, 300)); await campaign(1); holes = await uncovered(); }
} catch (e: any) { console.error('✗ Le moteur Rust refuse une demande : ' + e.message); failed++; }
rust.close(); session.disconnect();
if (!failed && holes.length) { console.error(`✗ ${holes.length} morceau(x) de règle que les essais n'atteignent jamais : la parité n'y est pas prouvée. Enrichir tools/parite.ts.`); for (const h of holes) console.error('    ' + h); }
if (failed || holes.length) { console.error(`\n${failed} écart(s) sur ${done} comparaisons. Marche à suivre : docs/moteur-rust.md`); process.exit(1); }
console.log(`✓ Rust et TypeScript identiques : ${done} comparaisons, ${everyone.length} peuples dont ${official.length} du jeu, ${real.length} cartes, ${GAME_MODES.length} modes, en ${((Date.now() - t0) / 1000).toFixed(0)} s.`);
