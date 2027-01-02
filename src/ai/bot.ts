// IA d'LASTOMBÉ. Elle ne reçoit qu'une `View` : elle joue avec exactement les mêmes informations qu'un humain.
// Son comportement est décrit par un vecteur de poids, appris par auto-jeu (tools/train.ts).
import { pow } from './calc';
import { FACTIONS, MAPS, NEUTRAL, RAMPART_DEFENSE, SAVE_COST, COVER_COST, POTATO_COST, UNKNOWN, attackRate, called, cardArmies, chooseFaction, clash, distances, flightPath, guardOf, mustChoose, viewFor, walled, wildDefenseRate, type FactionDef, type FactionId, type GameState, type Orders, type View } from '../engine/engine';

export const GENES = {
  territory: 1, neutral: 0.5, enemy: 1.2, region: 2.2, regionFocus: 1.2, deny: 1.2,
  hill: 5, hillPull: 2, hillFinish: 12, hillBlock: 12, firstCapture: 3,
  cost: 0.45, deployCost: 0.25, expect: 0.35, margin: 0.5, threshold: 0.5,
  guard: 0.5, guardHill: 1.5, threat: 0.5, push: 0.7, enemyFirst: 0.5, defendShare: 0.3, bomb: 6, swap: 6,
  guess: 3, guessGrow: 0.4, regroup: 2, rampart: 2, hidden: 0.65, chain: 1, creep: 2, haul: 3,
};
export type Genome = Record<keyof typeof GENES, number>;
export const GENE_KEYS = Object.keys(GENES) as (keyof typeof GENES)[];

/** Attrait d'un monument pour l'IA, en plus de ses renforts. */
export const SITE_PULL = 0.5;
/** Valeur d'une armée gagnée au tour suivant, à la même échelle que `region` pour une zone d'une armée. */
export const GAIN_WORTH = 4;
const foeDefense = (f: FactionDef, whole: () => boolean) => f.steady ?? (f.oath && whole() ? f.oath : f.defense);
/** Intention d'un plan : multiplicateur d'intérêt par territoire, en plus des poids. */
export type Bias = ArrayLike<number>;

export function botOrders(v: View, g: Genome, rand: () => number, noise = 0.08, bias?: Bias): Orders {
  const map = MAPS[v.settings.mapId], terr = map.territories, me = v.me, cfg = v.settings, n = terr.length, stay = guardOf(v, v.players[v.me]?.faction);
  const out: Orders = { cards: [], deploy: [], moves: [] };
  if (!v.players[me]?.alive) return out;
  const dist = distances(map), hills = cfg.mode === 'collines' ? map.hills : [];
  // Ce qu'il faut tenir pour gagner : les collines pour tous, ou ma mission, que les autres ignorent comme j'ignore la leur.
  const goals = v.mission ?? hills, goal = new Set(goals), held = goals.filter((t) => v.owner[t] === me).length;
  const { twice, flying, noZones, perGain = 0, plunder = 0, peace = 0, pilgrim = 0 } = FACTIONS[v.players[me].faction];
  // Pour le Champion, on compte sur l'attaque ordinaire : ses 0,8 sont une bonne surprise, car déplacer les renforts peut changer de champion.
  const attackOn = (t: number) => attackRate(cfg, v.players[me].faction, v.owner[t], v.crown), wildDefense = wildDefenseRate(cfg, v.players[me].faction);
  const enemyAt = (t: number) => v.owner[t] >= 0 && v.owner[t] !== me;
  const guess = g.guess + v.turn * g.guessGrow;
  const army = v.armies.map((a, t) => a ?? (v.owner[t] >= 0 ? guess * (FACTIONS[v.players[v.owner[t]].faction].hidden ? g.hidden : 1) : terr[t].neutral));
  const own: number[] = [];
  for (let t = 0; t < n; t++) if (v.owner[t] === me) own.push(t);
  const defRate = (t: number) => walled(map, t, enemyAt(t) ? foeDefense(FACTIONS[v.players[v.owner[t]].faction], () => map.regions[terr[t].region].members.every((x) => v.owner[x] === v.owner[t])) ?? cfg.defense : wildDefense);

  const queen = v.players[me].queen, foeOf = (t: number) => (enemyAt(t) ? FACTIONS[v.players[v.owner[t]].faction] : null);

  let budget = v.income;
  for (const c of v.cards) {
    // Quitte ou double se tente quand on est à la traîne, et jamais avec des renforts gagnés par une autre carte.
    const go = c.type === 'renfort' || c.type === 'pacte' || c.type === 'eclaireur' || c.type === 'tresor' || (c.type === 'quitte' && v.turn > 5 && v.income <= cfg.baseIncome + 2 && !v.cards.some((k) => cardArmies(cfg, k.type) > 0))
      || (c.type === 'appel' && called(map, v.owner, v.armies, me).length >= 4);
    if (go) { out.cards.push({ id: c.id }); budget += cardArmies(cfg, c.type); if (c.type === 'appel') for (const t of called(map, v.owner, v.armies, me)) army[t] = 1; }
  }
  for (const c of v.cards) if (c.type === 'placement' && budget >= SAVE_COST * 2) { out.cards.push({ id: c.id }); budget -= SAVE_COST; }
  // Colons : tant que la carte est surtout neutre, le territoire inconnu le plus proche.
  const bet = v.turn <= 4 && v.cards.find((c) => c.type === 'colons');
  if (bet) {
    const dark = v.owner.flatMap((o, t) => (o === UNKNOWN && !v.creeps?.includes(t) ? [t] : [])); let b = -1, bs = 1e9;
    for (const t of dark) for (const o of own) if (dist[t][o] < bs) { bs = dist[t][o]; b = t; }
    if (b >= 0) out.cards.push({ id: bet.id, target: b });
  }

  // Menace sur chaque territoire possédé
  const threat = new Array<number>(n).fill(0);
  for (const t of own) {
    let m = 0, sum = 0;
    for (const a of terr[t].adj) if (v.owner[a] >= 0 && v.owner[a] !== me) { const x = army[a] - stay; m = Math.max(m, x); sum += x; }
    if (sum > 0 || m > 0) threat[t] = (m + 0.4 * (sum - m)) + g.expect * 5;
  }

  // Assurance : quand plusieurs territoires risquent de tomber.
  for (const c of v.cards) if (c.type === 'assurance' && budget >= COVER_COST && own.filter((t) => threat[t] > army[t]).length >= 3) { out.cards.push({ id: c.id }); budget -= COVER_COST; }
  /** Territoires rasés à la fin de ce tour : inutile d'y mourir. */
  const doomed = new Set(v.fuses?.filter((x) => x.until <= v.turn).map((x) => x.t));

  // Valeur de chaque cible
  const hillOwner = new Map<number, number>();
  for (const h of hills) if (v.owner[h] >= 0) hillOwner.set(v.owner[h], (hillOwner.get(v.owner[h]) ?? 0) + 1);
  const value = new Array<number>(n).fill(0);
  const regionLeft = map.regions.map((r) => r.members.reduce((a, t) => a + (v.owner[t] === me ? 0 : 1 + army[t] * 0.25), 0));
  const regionPull = regionLeft.map((left, r) => (noZones ? 0 : (g.region * map.regions[r].value) / pow(Math.max(1, left), g.regionFocus)));
  const regionHeld = map.regions.map((r) => { const o = v.owner[r.members[0]]; return o >= 0 && o !== me && r.members.every((t) => v.owner[t] === o); });
  for (let t = 0; t < n; t++) {
    if (v.owner[t] === me || v.owner[t] === UNKNOWN) continue;
    const r = terr[t].region, rv = map.regions[r].value;
    let x = g.territory + (v.owner[t] === NEUTRAL ? g.neutral : g.enemy);
    x += perGain * GAIN_WORTH;
    if (enemyAt(t)) x += (plunder - peace / 2 + (v.players[me].potato ?? 0) * POTATO_COST) * GAIN_WORTH;
    if (enemyAt(t) && v.players[v.owner[t]].queen === t) x += g.deny * foeOf(t)!.queen!;
    if (pilgrim && map.regions[r].members.every((a) => v.owner[a] !== me)) x += pilgrim * GAIN_WORTH;
    x += regionPull[r];
    if (regionHeld[r]) x += g.deny * rv;
    if (v.creeps?.includes(t)) x += g.creep;
    const site = terr[t].site; if (site) x += (g.region + (enemyAt(t) ? g.deny : 0)) * (site.income ?? 0) + SITE_PULL;
    if (doomed.has(t)) x *= 0.2;
    let pull = 0;
    for (const h of goals) {
      if (v.owner[h] === me) continue;
      const heat = (hillOwner.get(v.owner[h]) ?? 0) >= 2 ? 2 : 1;
      pull = Math.max(pull, (g.hillPull * heat) / (1 + dist[t][h]));
      if (h === t) {
        x += g.hill;
        if (held === goals.length - 1) x += g.hillFinish;
        const k = hillOwner.get(v.owner[h]) ?? 0;
        if (k >= 2) x += g.hillBlock * (k - 1);
      }
    }
    value[t] = (x + pull) * (bias ? bias[t] : 1) * (1 + noise * (rand() * 2 - 1));
  }

  // Bombe : sur la plus grosse pile adjacente, pondérée par l'intérêt de la cible
  for (const c of v.cards) if (c.type === 'bombe') {
    let b = -1, bs = g.bomb;
    for (const t of own) for (const a of terr[t].adj) if (v.owner[a] !== me) { const s = army[a] * 0.5 + (army[a] >= 4 ? value[a] * 0.4 : 0); if (s > bs) { bs = s; b = a; } }
    if (b >= 0) { out.cards.push({ id: c.id, target: b }); army[b] = Math.floor(army[b] / 2); }
  }

  const stock = army.slice(); // armées après déploiement
  const free = new Array<number>(n).fill(0);
  for (const t of own) free[t] = army[t] - stay;
  for (const x of v.stuck ?? []) free[x.t] -= x.n;
  const deployed = new Array<number>(n).fill(0);
  const targets = new Map<number, { from: number; n: number; left: number }>();
  const need = (t: number, extra: number) => {
    const d = Math.max(0, Math.round(army[t] + extra)), attack = attackOn(t), foe = foeOf(t);
    let k = Math.max(1, Math.floor(d / attack) - 1);
    while (!clash(k, d, attack, defRate(t), cfg.guard, foe).captured) k++;
    return { k, loss: clash(k, d, attack, defRate(t), cfg.guard, foe).lostA };
  };
  const wants = (t: number) => (doomed.has(t) ? 0 : (goal.has(t) || t === queen ? g.guardHill : g.guard) * threat[t]);

  // Plus les armées s'accumulent sans servir, plus l'IA accepte de prendre des risques (évite les parties figées).
  const idle = own.reduce((a, t) => a + free[t], 0), patience = Math.max(0, 1 - idle / (v.income * 5));
  // Coût de chaque cible : il ne dépend que d'elle, on ne le calcule qu'une fois.
  const costs: ({ k: number; loss: number } | undefined)[] = [];
  const costOf = (t: number) => (costs[t] ??= (() => { const e = enemyAt(t), nd = need(t, e ? g.expect * 5 : 0); return { k: nd.k + (e ? Math.round(g.margin * 2) : 0), loss: nd.loss }; })());
  interface Pick { t: number; from: number; k: number; add: number; loss: number; s: number }
  /** Meilleure attaque possible depuis un territoire. */
  const bestFrom = (from: number): Pick | null => {
    let best: Pick | null = null; const w = wants(from);
    for (const t of terr[from].adj) {
      if (v.owner[t] === me || targets.has(t)) continue;
      const { k, loss } = costOf(t), add = Math.max(0, k - free[from]);
      if (add > budget) continue;
      const after = stock[from] + add - k;
      const risk = Math.max(0, w - after);
      const s = value[t] - g.cost * loss - g.deployCost * add - 0.15 * risk * patience;
      if (!best || s > best.s) best = { t, from, k, add, loss, s };
    }
    return best;
  };
  const picks = own.map(bestFrom), floor = g.threshold * patience - (1 - patience) * 0.5;
  for (let iter = 0; iter < 40; iter++) {
    let best: Pick | null = null, bs = floor - (targets.size ? 0 : g.firstCapture);
    for (let i = 0; i < own.length; i++) {
      let c = picks[i]; if (!c) continue;
      // Un choix déjà pris ou devenu trop cher se recalcule ; les autres n'ont pas changé.
      if (targets.has(c.t) || c.add > budget) { c = picks[i] = bestFrom(own[i]); if (!c) continue; }
      if (c.s > bs) { bs = c.s; best = c; }
    }
    if (!best) break;
    const { t, from, k, add, loss } = best;
    budget -= add; deployed[from] += add; stock[from] += add - k; free[from] += add - k;
    targets.set(t, { from, n: k, left: k - loss });
    picks[own.indexOf(from)] = bestFrom(from);
  }

  // Défense puis poussée avec le reste du déploiement
  const urgency = (t: number) => (goal.has(t) ? 100 : 0) + threat[t];
  const need2 = own.filter((t) => threat[t] > 0 && !doomed.has(t)).sort((a, b) => urgency(b) - urgency(a));
  let def = Math.round(budget * g.defendShare);
  for (const t of need2) { const x = Math.min(def, budget, Math.max(0, Math.ceil(wants(t) - stock[t]))); if (x > 0) { deployed[t] += x; stock[t] += x; budget -= x; def -= x; } }
  if (budget > 0) {
    let b = own[0], bs = -1e9;
    for (const t of own) { let s = threat[t] * g.threat; for (const a of terr[t].adj) if (v.owner[a] !== me) s = Math.max(s, s * 0.5 + value[a]); if (s > bs) { bs = s; b = t; } }
    deployed[b] += budget; stock[b] += budget; free[b] += budget; budget = 0;
  }
  for (const t of own) if (deployed[t]) out.deploy.push({ t, n: deployed[t] });

  // Les surplus suivent l'attaque quand la base n'est pas menacée
  for (const [t, a] of targets) {
    const spare = Math.min(free[a.from], Math.floor(stock[a.from] - stay - Math.max(0, wants(a.from))));
    const x = Math.floor(spare * Math.min(1, g.push));
    if (x > 0 && value[t] > 0) { a.n += x; a.left += x; free[a.from] -= x; stock[a.from] -= x; }
  }
  const attacks = [...targets].map(([to, a]) => ({ from: a.from, to, n: a.n, left: a.left }));
  attacks.sort((a, b) => { const k = (m: { to: number }) => (enemyAt(m.to) ? g.enemyFirst - 0.5 : 0) * 20 + value[m.to]; return k(b) - k(a); });
  for (const a of attacks) out.moves.push({ from: a.from, to: a.to, n: a.n });

  if (twice) for (const a of attacks) {
    let b = -1, bs = g.threshold + g.chain;
    for (const t of terr[a.to].adj) if (v.owner[t] !== me && v.owner[t] !== UNKNOWN && !targets.has(t)) {
      const nd = need(t, enemyAt(t) ? g.expect * 5 : 0);
      const s = value[t] - g.cost * nd.loss;
      if (nd.k <= a.left - stay && s > bs) { bs = s; b = t; }
    }
    if (b >= 0) { targets.set(b, { from: a.to, n: a.left - stay, left: 0 }); out.moves.push({ from: a.to, to: b, n: a.left - stay }); }
  }

  // Une armée de front sans emploi rejoint un front voisin plus prometteur
  const reach = (t: number) => { let s = 0; for (const a of terr[t].adj) if (v.owner[a] !== me) s = Math.max(s, value[a]); return s; };
  for (const t of own) {
    if (free[t] <= 0) continue;
    const spare = Math.floor(Math.min(free[t], stock[t] - stay - Math.max(0, wants(t)))), here = reach(t);
    if (doomed.has(t)) { const a = terr[t].adj.find((x) => v.owner[x] === me && !doomed.has(x)); if (a !== undefined && spare > 0) { out.moves.push({ from: t, to: a, n: spare }); free[t] -= spare; stock[t] -= spare; } continue; }
    if (spare <= 0 || here === 0) continue;
    let b = -1, bs = here * (1 + g.regroup * 0.2) + g.regroup;
    for (const a of terr[t].adj) if (v.owner[a] === me && reach(a) > bs) { bs = reach(a); b = a; }
    if (b >= 0) { out.moves.push({ from: t, to: b, n: spare }); free[t] -= spare; stock[t] -= spare; }
  }

  // Les armées de l'intérieur rejoignent le front le plus utile
  let fronts: { f: number; s: number }[] | null = null;
  for (const t of own) {
    if (free[t] <= 0 || terr[t].adj.some((a) => v.owner[a] !== me)) continue;
    fronts ??= own.flatMap((f) => {
      let s = threat[f] * g.threat * 0.5, front = false;
      for (const a of terr[f].adj) if (v.owner[a] !== me) { front = true; s = Math.max(s, value[a]); }
      return front ? [{ f, s }] : [];
    });
    let b = -1, bs = -1e9;
    for (const x of fronts) { const s = x.s - dist[t][x.f] * g.haul; if (s > bs) { bs = s; b = x.f; } }
    if (b < 0) continue;
    if (flying && flightPath(map, v.owner, me, t, b)) { if (free[t] >= 1) out.moves.push({ from: t, to: b, n: Math.floor(free[t]) }); continue; }
    const step = terr[t].adj.filter((a) => v.owner[a] === me).sort((x, y) => dist[x][b] - dist[y][b])[0];
    if (step !== undefined) { out.moves.push({ from: t, to: step, n: Math.floor(free[t]) }); }
  }

  const lured = new Set(v.lures?.map((l) => l.t));
  for (const c of v.cards) {
    // Le Leurre va au même endroit que le Rempart : là où la menace dépasse le plus les défenseurs.
    if (c.type === 'rempart' || c.type === 'leurre') {
      let b = -1, bs = g.rampart;
      for (const t of own) if (c.type === 'rempart' || !lured.has(t)) { const s = (threat[t] - stock[t] * 0.3) * (goal.has(t) ? 2 : 0.6); if (s > bs) { bs = s; b = t; } }
      if (b >= 0) { out.cards.push({ id: c.id, target: b }); if (c.type === 'leurre') lured.add(b); }
    }
    // Embuscade : la plus grosse garnison menacée. Bombe à retardement : la meilleure prise adverse en vue.
    if (c.type === 'embuscade') {
      let b = -1, bs = 3;
      for (const t of own) if (threat[t] > 0 && !lured.has(t) && stock[t] > bs) { bs = stock[t]; b = t; }
      if (b >= 0) { out.cards.push({ id: c.id, target: b }); lured.add(b); }
    }
    if (c.type === 'retard') {
      let b = -1, bs = 0;
      for (let t = 0; t < n; t++) if (enemyAt(t) && !v.fuses?.some((x) => x.t === t)) { const s = value[t] + army[t] * 0.3; if (s > bs) { bs = s; b = t; } }
      if (b >= 0) out.cards.push({ id: c.id, target: b });
    }
    if (c.type === 'echange' && out.moves.length) {
      const busy = new Set(out.moves.map((m) => m.from));
      let big = -1, weak = -1;
      for (const t of own) if (!busy.has(t)) { if (threat[t] === 0 && (big < 0 || stock[t] > stock[big])) big = t; if (threat[t] > 0 && (weak < 0 || threat[t] - stock[t] > threat[weak] - stock[weak])) weak = t; }
      if (big >= 0 && weak >= 0 && stock[big] - stock[weak] >= g.swap) out.cards.push({ id: c.id, target: big, target2: weak });
    }
  }
  return out;
}

/** Le peuple que prend l'IA parmi ceux proposés. Au hasard pour l'instant : c'est ici que se branche un choix plus malin. */
export const botFaction = (v: View, rand: () => number): FactionId => v.offer![Math.floor(rand() * v.offer!.length)];
/** Les IA et les joueurs absents choisissent leur peuple avant la résolution du premier tour. */
export function chooseMissing(s: GameState, rand: () => number) {
  s.players.forEach((_, p) => { if (mustChoose(s, p)) chooseFaction(s, p, botFaction(viewFor(s, p), rand)); });
}
