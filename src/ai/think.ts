// IA qui réfléchit : elle essaie plusieurs plans, joue quelques tours imaginaires avec les vraies règles, garde le meilleur.
// Comme elle s'appuie sur le moteur, elle tient compte des pouvoirs de chaque peuple sans réglage particulier.
import { MAPS, PACT_ARMIES, distances, incomeOf, nextRandom, resolveTurn, sanitize, viewFor, type GameState, type Orders, type View } from '../engine/engine';
import { GENE_KEYS, botOrders, type Bias, type Genome } from './bot';
import { exp, log, pow } from './calc';
import { genomeFor } from './genomes';
import { follow, newMemory, wary, type Memory } from './memory';

export interface Budget { /** Plans essayés. */ plans: number; /** Mondes imaginés au premier tri, doublés à chaque tri suivant. */ worlds: number; /** Tours joués d'avance. */ depth: number; /** Retouches essayées sur le meilleur plan. */ edits?: number;
  /** Durée maximale en millisecondes : au-delà, l'IA garde le meilleur plan trouvé. */ limit?: number }
/** Réglage du jeu : assez léger pour un téléphone et pour l'offre gratuite de Cloudflare. */
export const GAME_BUDGET: Budget = { plans: 16, worlds: 1, depth: 2, limit: 250 };

/** Poids de l'évaluation : territoires, armées, renforts, une colline, deux collines (en Mission : avancée, une seule cible manquante), cartes ; puis leur variation au fil des tours. */
export const W = {
  conquete: [1.712, 1.608, 0.957, 0, 0, 0.401, -3.025, 0.496, 4.64, 0, 0, -0.368],
  mission: [1.305, 1.188, 1.384, 0.168, 0.008, 0.323, 0.907, 1.144, 2.22, -0.165, 0.19, -0.276],
  collines: [1.755, 1.078, 0.681, 0.473, 0.568, 0.228, -3.21, 0.629, 4.649, -0.203, -0.087, -0.226],
};
/** Avancée d'une mission : 1 par territoire tenu, moins pour ceux qui sont loin ; et s'il n'en manque qu'un. */
export function progress(s: Pick<GameState, 'settings' | 'owner'>, p: number, mission: number[]): [number, number] {
  const D = distances(MAPS[s.settings.mapId]), near = mission.map(() => 99);
  s.owner.forEach((o, t) => { if (o === p) mission.forEach((g, i) => { near[i] = Math.min(near[i], D[g][t]); }); });
  return [near.reduce((a, d) => a + 1 / (1 + d), 0), +(near.filter((d) => d === 0).length === mission.length - 1)];
}
/** Avancée moyenne d'un joueur dont la mission est inconnue, selon sa part de la carte. */
const typical = (share: number) => PROGRESS[0] + PROGRESS[1] * log(share * 200 + 1);
export const PROGRESS = [-0.484, 0.642];
/** Chances de victoire estimées de `me`. */
export function outlook(s: GameState, me: number): number {
  if (s.winner !== null) return s.winner === me ? 1 : 0;
  if (!s.players[me].alive) return 0;
  const w = W[s.settings.mode], map = MAPS[s.settings.mapId], P = s.players.length, ph = Math.min(1.5, Math.max(0, (s.turn - 1) / 12));
  const terr = new Array<number>(P).fill(0), arm = new Array<number>(P).fill(0);
  s.owner.forEach((o, t) => { if (o >= 0) { terr[o]++; arm[o] += s.armies[t]; } });
  const z = s.players.map((p, i) => {
    if (!p.alive) return -Infinity;
    const h = s.settings.mode === 'collines' ? map.hills.filter((t) => s.owner[t] === i).length : 0;
    const [a, b] = s.settings.mode !== 'mission' ? [+(h === 1), +(h === 2)] : i === me && p.mission ? progress(s, i, p.mission) : [typical(terr[i] / s.owner.length), 0];
    const f = [log((terr[i] / s.owner.length) * 200 + 1), log(arm[i] + 1), log(incomeOf(s, i) + 1), a, b, p.cards.length];
    return f.reduce((a, x, k) => a + x * (w[k] + ph * w[k + 6]), 0);
  });
  const m = Math.max(...z), e = z.map((x) => exp(x - m));
  return e[me] / e.reduce((a, x) => a + x, 0);
}

/** Mondes possibles suivis en parallèle. */
export const WORLDS = 12;
interface Plan { genome: Genome; bias?: Bias; noise: number }
/** Des façons de jouer très différentes, puis des variantes au hasard. */
function plans(v: View, g: Genome, count: number, rand: () => number, last?: number[]): Plan[] {
  const map = MAPS[v.settings.mapId], n = map.territories.length, D = distances(map), me = v.me;
  const mul = (o: Partial<Genome>) => { const r = { ...g }; for (const [k, x] of Object.entries(o)) r[k as keyof Genome] *= x as number; return r; };
  const at = (f: (t: number) => number) => Array.from({ length: n }, (_, t) => f(t));
  const foes = [...new Set(v.owner.filter((o) => o >= 0 && o !== me))], out: Plan[] = [{ genome: g, noise: 0 }];
  if (last) out.push({ genome: g, bias: last, noise: 0.05 });
  out.push({ genome: g, bias: at((t) => (v.owner[t] >= 0 ? 0.15 : 1)), noise: 0 });                       // s'étendre dans les neutres
  out.push({ genome: mul({ guard: 2, defendShare: 2, threshold: 3 }), noise: 0 });                         // tenir et accumuler
  out.push({ genome: mul({ enemy: 2, deny: 2, cost: 0.6, push: 1.3 }), noise: 0 });                        // frapper
  for (const f of foes) out.push({ genome: g, bias: at((t) => (v.owner[t] === f ? 2.5 : v.owner[t] >= 0 ? 0.3 : 1)), noise: 0 }); // une seule cible
  if (v.settings.mode !== 'conquete') out.push({ genome: mul({ hill: 6, hillPull: 6 }), noise: 0 });
  const mine = v.owner.flatMap((o, t) => (o === me ? [t] : []));
  while (out.length < count) {
    const r = { ...g }; for (const k of GENE_KEYS) r[k] *= exp((rand() + rand() + rand() - 1.5) * 1.1);
    // Un secteur de la carte à privilégier
    const c = mine[Math.floor(rand() * mine.length)], reach = 2 + Math.floor(rand() * 4), k = 1 + rand() * 3;
    out.push({ genome: rand() < 0.5 ? r : g, bias: rand() < 0.75 ? at((t) => (D[c][t] <= reach ? k : 1)) : undefined, noise: 0.1 });
  }
  return out.slice(0, count);
}

/** Greffe les ordres d'un autre plan dans un secteur de la carte, le reste vient du premier. */
function graft(a: Orders, b: Orders, near: (t: number) => boolean, budget: number): Orders {
  const dep = [...a.deploy.filter((d) => !near(d.t)), ...b.deploy.filter((d) => near(d.t))], deploy: Orders['deploy'] = [];
  let left = budget; for (const d of dep) { const n = Math.min(d.n, left); if (n > 0) { deploy.push({ t: d.t, n }); left -= n; } }
  if (left > 0) { const d = deploy.filter((x) => near(x.t)).pop() ?? deploy[0] ?? a.deploy[0] ?? b.deploy[0]; if (d) { const e = deploy.find((x) => x.t === d.t); if (e) e.n += left; else deploy.push({ t: d.t, n: left }); } }
  // On garde le rang de chaque ordre : les premiers passent avant ceux des adversaires.
  const rank = (o: Orders, keep: boolean) => o.moves.map((m, i) => ({ m, r: i / Math.max(1, o.moves.length) })).filter((x) => near(x.m.from) === keep);
  return { cards: a.cards, deploy, moves: [...rank(a, false), ...rank(b, true)].sort((x, y) => x.r - y.r).map((x) => x.m) };
}

/** Ordres d'une IA qui réfléchit. `memory` est mise à jour ; sans elle, l'IA ne se souvient de rien. */
export function thinkOrders(v: View, b: Budget, rand: () => number, memory: Memory = newMemory(v), base: Genome = genomeFor(v.settings.mode)): Orders {
  const me = v.me; if (!v.players[me]?.alive) return { cards: [], deploy: [], moves: [] };
  v = wary(memory, v);
  const common = genomeFor(v.settings.mode); // les autres sont supposés jouer de la façon commune
  const known = follow(memory, v, common, WORLDS, rand); let turn = Math.floor(rand() * known.length);
  interface World { s: GameState; foes: (Orders | null)[]; seed: number }
  const imagined = (): World => { const s = { ...known[turn++ % known.length], rng: Math.floor(rand() * 2 ** 31) }; return { s, seed: Math.floor(rand() * 2 ** 31), foes: s.players.map((p, i) => (p.alive && i !== me ? sanitize(s, i, botOrders(viewFor(s, i), common, rand)) : null)) }; };
  /** Joue un plan dans un monde imaginé. Mêmes hasards pour tous les plans : on compare les plans, pas la chance. */
  const play = (w: World, orders: Orders, p: Plan) => {
    const r = { rng: w.seed }, rnd = () => nextRandom(r);
    let x = resolveTurn(w.s, w.foes.map((o, i) => (i === me ? orders : o)), false).state;
    for (let d = 1; d < b.depth && x.winner === null && x.players[me].alive; d++) x = resolveTurn(x, x.players.map((q, i) => (q.alive ? botOrders(viewFor(x, i), i === me ? p.genome : common, rnd, 0.08, i === me ? p.bias : undefined) : null)), false).state;
    return outlook(x, me);
  };
  // Effectifs invisibles : on raisonne sur la moyenne des mondes possibles.
  const seen: View = v.armies.some((a, t) => a === null && v.owner[t] >= 0) ? { ...v, armies: v.armies.map((a, t) => { if (a !== null || v.owner[t] < 0) return a; const l = known.filter((w) => w.owner[t] === v.owner[t]); return l.length ? Math.round(l.reduce((x, w) => x + w.armies[t], 0) / l.length) : null; }) } : v;
  const list = plans(v, base, b.plans, rand, memory.plan).map((p) => ({ p, orders: botOrders(seen, p.genome, rand, p.noise, p.bias), sum: 0 }));
  let alive = list, worlds = b.worlds;
  const start = Date.now(), late = () => b.limit !== undefined && Date.now() - start > b.limit;
  while (alive.length > 1 && !late()) {
    for (let w = 0; w < worlds && !late(); w++) { const world = imagined(); for (const c of alive) c.sum += play(world, c.orders, c.p); }
    alive = alive.slice().sort((a, c) => c.sum - a.sum).slice(0, Math.ceil(alive.length / 2)); worlds *= 2;
  }
  const best = alive.reduce((a, c) => (c.sum > a.sum ? c : a)); let orders = best.orders;
  if (b.edits) {
    const map = MAPS[v.settings.mapId], D = distances(map), mine = v.owner.flatMap((o, t) => (o === me ? [t] : []));
    const budget = v.income + v.cards.reduce((a, c) => a + (c.type === 'renfort' ? v.settings.reinforceValue : c.type === 'pacte' ? PACT_ARMIES : 0), 0);
    const tests = Array.from({ length: Math.max(4, b.worlds * 3) }, imagined); let ref = tests.map((w) => play(w, orders, best.p));
    const ranked = list.slice().sort((a, c) => c.sum - a.sum);
    for (let e = 0; e < b.edits; e++) {
      const donor = ranked[Math.floor(pow(rand(), 1.5) * ranked.length)]; if (donor === best && e < 4) continue;
      const c = mine[Math.floor(rand() * mine.length)], reach = 1 + Math.floor(rand() * 4), child = graft(orders, donor.orders, (t) => D[c][t] <= reach, budget);
      let gain = 0; const got: number[] = [];
      for (let k = 0; k < tests.length; k++) { got.push(play(tests[k], child, best.p)); gain += got[k] - ref[k]; if (k === 1 && gain < -0.02) break; }
      if (got.length === tests.length && gain / tests.length > 0.002) { orders = child; ref = got; }
    }
  }
  memory.plan = best.p.bias ? Array.from(best.p.bias) : undefined;
  memory.orders = orders;
  return orders;
}
