// Mémoire de l'IA : ce qu'elle a vu les tours précédents, et ce qu'elle en déduit. Elle ne lit que des `View`.
import { log } from './calc';
import { CREEP_ARMIES, CREEP_SHARE, FACTIONS, MAPS, NEUTRAL, UNKNOWN, attackRate, distances, fight, resolveTurn, sanitize, viewFor, walled, wildDefenseRate, type GameState, type Orders, type View } from '../engine/engine';
import { botOrders, type Genome } from './bot';

export interface Memory { turn: number; owner: number[]; armies: number[]; /** Tour de la dernière observation ; 0 = jamais. */ seen: number[]; /** Intention du dernier plan retenu. */ plan?: number[];
  /** Mondes possibles, suivis de tour en tour, et ordres donnés au dernier tour. */ worlds?: GameState[]; orders?: Orders;
  /** Neutres qui ont tenu contre toute logique : effectif supposé, et tour où l'on cesse de se méfier. */ odd?: Record<number, { n: number; until: number }> }
export const newMemory = (v: View): Memory => ({ turn: 0, owner: v.owner.map(() => NEUTRAL), armies: MAPS[v.settings.mapId].territories.map((t) => t.neutral), seen: v.owner.map(() => 0) });
export function remember(m: Memory, v: View): Memory {
  m.turn = v.turn;
  v.owner.forEach((o, t) => { if (o === UNKNOWN) return; m.owner[t] = o; m.seen[t] = v.turn; if (v.armies[t] !== null) m.armies[t] = v.armies[t]!; else if (o >= 0) m.armies[t] = -1; });
  return m;
}
/** Se méfie des « neutres » qui ont repoussé une attaque censée réussir : un joueur déguisé s'y cache peut-être. Comme un humain, l'IA ne le déduit que de ses échecs. */
export function wary(m: Memory, v: View): View {
  const cfg = v.settings, f = v.players[v.me].faction; if (!cfg.factions || cfg.fog !== 'normal') return v;
  if (m.turn === v.turn - 1) for (const o of m.orders?.moves ?? []) {
    if (m.owner[o.to] !== NEUTRAL || v.owner[o.to] !== NEUTRAL || v.owner[o.from] !== v.me) continue;
    if (fight(o.n, m.armies[o.to], attackRate(cfg, f, NEUTRAL), walled(MAPS[cfg.mapId], o.to, wildDefenseRate(cfg, f)), cfg.guard).captured) (m.odd ??= {})[o.to] = { n: Math.max(m.armies[o.to], o.n) + 2, until: v.turn + 5 };
  }
  if (!m.odd) return v;
  return { ...v, armies: v.armies.map((a, t) => { const x = m.odd![t]; return x && x.until > v.turn && v.owner[t] === NEUTRAL && a !== null ? Math.max(a, x.n) : a; }) };
}
/** Retire le mensonge moyen des effectifs qu'un peuple gonfle : comme un humain, l'IA sait qu'on lui ment, pas de combien. */
export function sober(v: View): View {
  const lie = (o: number) => (o >= 0 && o !== v.me ? Math.floor((FACTIONS[v.players[o].faction].bluff ?? 0) / 2) : 0);
  if (v.turn === 1 || v.winner !== null || !v.owner.some(lie)) return v;
  return { ...v, armies: v.armies.map((a, t) => (a === null ? a : Math.max(0, a - lie(v.owner[t])))) };
}
/** Part de la carte et armées d'un joueur moyen, relevées sur des parties d'IA. */
export const SHARE = [0.022, 0.05, 0.088, 0.112, 0.135, 0.155, 0.172, 0.187, 0.2, 0.212, 0.222, 0.231], ARMIES = [20, 18, 18, 21, 24.5, 28, 33, 39, 46, 53, 60, 66];
const at = (a: number[], t: number) => (t <= a.length ? a[t - 1] : a[a.length - 1] * (1 + (t - a.length) * (a === SHARE ? 0.04 : 0.16)));

/** Zones déjà complétées, pour les Marchands : on connaît leur nombre et celles qu'on tient, le reste est de l'histoire ancienne. */
function zonesOf(v: View): number[] | undefined {
  if (v.zones === undefined) return undefined;
  const held = MAPS[v.settings.mapId].regions.flatMap((R, r) => (R.members.every((t) => v.owner[t] === v.me) ? [r] : []));
  return [...held, ...Array<number>(Math.max(0, v.zones - held.length)).fill(-1)];
}
/** Tire un état complet plausible, compatible avec tout ce que le joueur sait. */
export function imagine(v: View, m: Memory, rand: () => number): GameState {
  const map = MAPS[v.settings.mapId], T = map.territories, n = T.length, me = v.me;
  const owner = m.owner.slice(), armies = m.armies.slice(), sure = v.owner.map((o) => o !== UNKNOWN);
  let myT = 0, myA = 0; v.owner.forEach((o, t) => { if (o === me) { myT++; myA += v.armies[t] ?? 0; } });
  const others = v.players.flatMap((p, i) => (p.alive && i !== me ? [i] : []));
  for (let t = 0; t < n; t++) if (!sure[t] && (owner[t] === me || (owner[t] >= 0 && !v.players[owner[t]].alive))) { owner[t] = others.length ? others[Math.floor(rand() * others.length)] : NEUTRAL; armies[t] = 1; }
  // Autres joueurs : ils se sont étendus à partir de ce qu'on connaît d'eux, là où l'on ne voit pas.
  const have = v.players.map(() => 0); owner.forEach((o) => { if (o >= 0) have[o]++; });
  const edge = others.map((p) => { const e: number[] = []; owner.forEach((o, t) => { if (o === p) e.push(t); }); return e; });
  const open = (t: number) => !sure[t] && owner[t] === NEUTRAL;
  const want = others.map(() => Math.min(n * 0.8, Math.max(1, (0.6 * at(SHARE, v.turn) * n + 0.4 * myT) * (0.7 + 0.6 * rand()))));
  if (v.settings.fog !== 'aucun') for (let guard = 0, moving = true; moving && guard < n; guard++) {
    moving = false;
    others.forEach((p, i) => {
      if (have[p] >= want[i]) return;
      for (let k = 0; k < 6; k++) {
        const near = edge[i].length && rand() > 0.03 ? T[edge[i][Math.floor(rand() * edge[i].length)]].adj : null;
        const t = near ? near[Math.floor(rand() * near.length)] : Math.floor(rand() * n);
        if (!open(t)) continue;
        owner[t] = p; armies[t] = 1; have[p]++; edge[i].push(t); moving = true; break;
      }
      if (!moving && guard < 30) moving = true;
    });
  }
  // Effectifs inconnus : on répartit ce qui manque au total attendu, surtout sur les fronts.
  others.forEach((p, i) => {
    let known = 0; const blur: number[] = [], w: number[] = []; let sum = 0;
    for (const t of edge[i]) if (owner[t] === p) {
      if (v.armies[t] !== null) { known += armies[t]; continue; }
      const front = T[t].adj.some((a) => owner[a] >= 0 && owner[a] !== p), age = v.turn - m.seen[t];
      if (m.seen[t] && armies[t] >= 0 && age <= 2 && !sure[t]) { known += armies[t]; continue; }
      blur.push(t); const x = (front ? 2.5 : 1) * -log(1 - rand() * 0.98); w.push(x); sum += x;
    }
    const total = (0.6 * at(ARMIES, v.turn) + 0.4 * myA) * (0.7 + 0.6 * rand()), rest = Math.max(blur.length * 0.8, total - known);
    blur.forEach((t, k) => { armies[t] = Math.max(FACTIONS[v.players[p].faction].guard ? 1 : 0, Math.round((rest * w[k]) / sum)); });
  });
  for (let t = 0; t < n; t++) if (armies[t] < 0) armies[t] = 1;
  const per = v.settings.piecesPerCard, duel = !!FACTIONS[v.players[me].faction].duel;
  return {
    settings: v.settings, turn: v.turn, rng: Math.floor(rand() * 2 ** 31), owner, armies, cycle: v.players.map((_, i) => i), scouting: [],
    creeps: v.creeps?.filter((t) => { if (owner[t] !== NEUTRAL) return false; armies[t] = CREEP_ARMIES; return true; }), winner: null, crown: duel ? undefined : v.crown, stuck: v.stuck, lures: v.lures, fuses: v.fuses,
    players: v.players.map((p, i) => {
      const f = FACTIONS[p.faction], gains = i === me ? v.gains : f.perGain ? Math.round(3 + rand() * 6) : f.feast ? Math.floor(rand() * (f.feast + 1)) : undefined;
      // Un peuple qu'on lit n'est plus déguisé ; s'il l'est, on lit autre chose et on n'en sait rien.
      return i === me ? { alive: p.alive, faction: p.faction, cards: v.cards.slice(), pieces: v.pieces, gains, bare: !v.disguised, reborn: p.reborn, queen: p.queen, marks: duel ? v.crown : undefined, zones: zonesOf(v), owed: v.owed, debt: v.debt, credit: v.credit, potato: p.potato, been: v.been, mission: v.mission }
        : { alive: p.alive && owner.includes(i), faction: p.faction, bare: true, reborn: p.reborn, queen: p.queen, potato: p.potato, cards: p.alive && v.turn > per && rand() < 1 / per ? [{ id: 90000 + i, type: 'renfort' as const, from: 'fragments' as const, turn: v.turn }] : [], pieces: Math.floor(rand() * per), gains };
    }),
  };
}

/** Premier tour : adversaires posés au hasard, loin des régions connues, comme à la distribution. */
function opening(v: View, m: Memory, rand: () => number): GameState {
  const s = imagine(v, m, rand), map = MAPS[v.settings.mapId], n = map.territories.length, D = distances(map), taken: number[] = [];
  for (let t = 0; t < n; t++) if (v.owner[t] === UNKNOWN) { s.owner[t] = NEUTRAL; s.armies[t] = map.territories[t].neutral; } else if (v.owner[t] >= 0) taken.push(t);
  const each = v.owner.filter((o) => o === v.me).length;
  for (let k = 0; k < each; k++) v.players.forEach((_, p) => {
    if (p === v.me) return;
    let pick = -1, far = -1;
    for (let i = 0; i < 9; i++) { const t = Math.floor(rand() * n); if (v.owner[t] !== UNKNOWN || v.creeps?.includes(t) || map.territories[t].hill || s.owner[t] !== NEUTRAL) continue; const d = Math.min(5, ...taken.map((u) => D[t][u])); if (d > far) { far = d; pick = t; } }
    if (pick >= 0) { s.owner[pick] = p; s.armies[pick] = v.settings.startArmies; taken.push(pick); }
  });
  // La place de tous les coffres est connue dès le départ.
  if (v.creeps) { s.creeps = v.creeps.slice(); for (const t of s.creeps) if (v.owner[t] === UNKNOWN) s.armies[t] = CREEP_ARMIES; }
  return s;
}

/** Corrige un monde imaginé avec ce que le joueur voit vraiment. Renvoie l'ampleur de l'erreur. */
function correct(s: GameState, v: View, rand: () => number): number {
  const T = MAPS[v.settings.mapId].territories, me = v.me; let miss = 0;
  v.owner.forEach((o, t) => {
    if (o !== UNKNOWN) {
      const a = v.armies[t];
      if (s.owner[t] !== o) { if (o >= 0 || s.owner[t] >= 0) miss += 1; s.owner[t] = o; s.armies[t] = a ?? 1 + Math.floor(rand() * 3); }
      else if (a !== null) { miss += Math.min(3, Math.abs(a - s.armies[t])) * 0.2; s.armies[t] = a; }
    } else if (s.owner[t] === me) {
      const near = T[t].adj.map((x) => v.owner[x]).filter((x) => x >= 0 && x !== me), foes = near.length ? near : v.players.flatMap((p, i) => (p.alive && i !== me ? [i] : []));
      s.owner[t] = foes.length ? foes[Math.floor(rand() * foes.length)] : NEUTRAL; s.armies[t] = 1; miss += 0.5;
    } else if (s.owner[t] >= 0 && !v.players[s.owner[t]].alive) s.owner[t] = NEUTRAL;
  });
  s.turn = v.turn; s.winner = null; s.scouting = [];
  // Ce qu'on voit fait foi ; dans le brouillard, un coffre connu a pu être pris, selon les mondes.
  if (v.creeps) { const had = s.creeps ?? []; s.creeps = v.creeps.filter((t) => v.owner[t] !== UNKNOWN || had.includes(t)); for (const p of s.players) p.chests = undefined; }
  s.players.forEach((p, i) => {
    p.alive = v.players[i].alive; p.faction = v.players[i].faction; p.reborn = v.players[i].reborn; p.queen = v.players[i].queen; p.potato = v.players[i].potato; if (i !== me) p.bare = true; // les peuples ne sont révélés qu'après le premier tour
    if (p.alive && !s.owner.includes(i)) { const hid = v.owner.flatMap((o, t) => (o === UNKNOWN ? [t] : [])); if (hid.length) { const t = hid[Math.floor(rand() * hid.length)]; s.owner[t] = i; s.armies[t] = 2; } }
  });
  s.players[me] = { ...s.players[me], cards: v.cards.slice(), pieces: v.pieces, gains: v.gains, bare: !v.disguised, zones: zonesOf(v), owed: v.owed, debt: v.debt, credit: v.credit, been: v.been }; const duel = !!FACTIONS[v.players[me].faction].duel; s.crown = duel ? undefined : v.crown; s.players[me].marks = duel ? v.crown : undefined; s.lures = v.lures; s.fuses = v.fuses;
  s.stuck = [...(v.stuck ?? []), ...(s.stuck ?? []).filter((x) => s.owner[x.t] !== me)];
  return miss;
}

/** Met à jour la mémoire au début d'un tour : les mondes possibles avancent d'un tour, puis se corrigent. */
export function follow(m: Memory, v: View, g: Genome, count: number, rand: () => number): GameState[] {
  if (m.turn === v.turn && m.worlds?.length) return m.worlds;
  const next = m.turn === v.turn - 1 && m.worlds?.length ? m.worlds : null;
  remember(m, v);
  if (!next) return (m.worlds = Array.from({ length: count }, () => (v.turn === 1 ? opening(v, m, rand) : imagine(v, m, rand))));
  const list = next.map((w) => {
    const r = resolveTurn(w, w.players.map((p, i) => (!p.alive ? null : i === v.me ? (m.orders ? sanitize(w, i, m.orders) : null) : botOrders(viewFor(w, i), g, rand, 0.3))), false).state;
    return { s: r, miss: correct(r, v, rand) };
  }).sort((a, b) => a.miss - b.miss);
  // Les mondes les plus démentis laissent la place à des copies des plus fidèles.
  const cut = Math.floor(list.length / 4), copy = (s: GameState): GameState => ({ ...s, owner: s.owner.slice(), armies: s.armies.slice(), players: s.players.map((p) => ({ ...p, cards: p.cards.slice() })) });
  for (let i = 0; i < cut; i++) list[list.length - 1 - i] = { s: copy(list[i].s), miss: 0 };
  return (m.worlds = list.map((x) => { x.s.rng = Math.floor(rand() * 2 ** 31); return x.s; }));
}
