// Lance des lots de parties sur le moteur Rust (sim/), avec les règles, peuples et cartes tels qu'ils sont en TypeScript.
// Chaque lot est contrôlé : quelques-unes de ses parties sont rejouées avec le moteur du jeu, et le moindre écart arrête la mesure.
import { playGame } from '../src/ai/play';
import { outlook } from '../src/ai/think';
import { DEFAULTS, MAPS, chestOverride } from '../src/engine/engine';
import { RustEngine, difference, playAsk, rulesData, type Job } from './moteur';
import { registerRaces } from './races';
export type { Job } from './moteur';

registerRaces();

/** Variante de carte, pour tester un réglage sans modifier les fichiers. */
export interface MapTweak { map?: string; neutral?: Record<string, number>; region?: Record<string, number>; starts?: Record<number, string[][]> }
export interface Result { winner: number | null; by?: string; turns: number; hillsAt: number[][]; income5: number[]; orders: number; cycle0: number; /** Chances de victoire estimées de chaque joueur à l'arrêt de la partie. */ odds: number[] }

function applyTweak(t: MapTweak) {
  const m = MAPS[t.map ?? DEFAULTS.mapId], at = (id: string) => m.territories.findIndex((x) => x.id === id);
  for (const [k, v] of Object.entries(t.neutral ?? {})) m.territories[at(k)].neutral = v;
  for (const [k, v] of Object.entries(t.region ?? {})) m.regions.find((r) => r.id === k)!.value = v;
  for (const [k, v] of Object.entries(t.starts ?? {})) (m.starts ??= {})[+k] = v.map((l) => l.map(at));
}
/** La même partie, jouée par le moteur du jeu. */
export function playHere(j: Job): Result {
  chestOverride.table = j.loot ?? null;
  const g = playGame(j.genomes, j.seed, j.opts, j.factions, j.slots, j.cap, j.brains, j.settled); chestOverride.table = null;
  return { winner: g.state.winner, by: g.state.winBy, turns: g.turns, hillsAt: g.hillsAt, income5: g.incomeAt5, orders: g.orders, cycle0: g.state.cycle[0], odds: j.genomes.map((_, p) => outlook(g.state, p)) };
}

let rust: RustEngine | null = null; const checked = new Set<string>();
/** Une partie réflexe par combinaison nouvelle de réglages et de peuples, et une avec réflexion par lancement. */
async function control(jobs: Job[]) {
  const list: Job[] = [];
  for (const j of jobs) {
    const key = JSON.stringify([rust!.data.length, j.opts, j.factions, !!j.loot]); if (checked.has(key) || list.length >= 40) continue;
    checked.add(key); list.push({ ...j, brains: [] });
  }
  const deep = jobs.find((j) => j.brains?.some(Boolean)); if (deep && !checked.has('réflexion')) { checked.add('réflexion'); list.push({ ...deep, cap: 8 }); }
  const got = await rust!.ask(list.map((j) => playAsk(j)));
  list.forEach((j, i) => { const d = difference(playHere(j), { ...got[i], winner: got[i].winner }); if (d) throw new Error(`Le moteur Rust ne suit plus les règles du jeu (graine ${j.seed}, ${JSON.stringify(j.opts)}, ${j.factions?.join('/')}) : ${d}. Lancer « npm run parite ».`); });
}
export async function runJobs(jobs: Job[], tweak?: MapTweak): Promise<Result[]> {
  const id = tweak?.map ?? DEFAULTS.mapId, before = tweak && structuredClone(MAPS[id]); if (tweak) applyTweak(tweak);
  try {
    const data = rulesData(); if (rust?.data !== data) { rust?.close(); rust = new RustEngine(data); }
    const res = rust.ask(jobs.map((j) => playAsk(j))); res.catch(() => {}); // le contrôle parle en premier
    await control(jobs); return await res;
  } finally { if (before) MAPS[id] = before; }
}
export const closePool = () => { rust?.close(); rust = null; };
