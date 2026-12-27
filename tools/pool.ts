// Petit pool de workers : distribue des lots de parties sur tous les cœurs.
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import os from 'node:os';
import { playGame } from '../src/ai/play';
import { chestOverride, DEFAULTS, MAPS, type CardType, type FactionId, type Settings } from '../src/engine/engine';
import type { Genome } from '../src/ai/bot';
import { outlook, type Budget } from '../src/ai/think';
import { registerRaces } from './races';

registerRaces();

export interface Job { genomes: Genome[]; seed: number; slots?: number[]; opts?: Partial<Settings>; factions?: FactionId[]; loot?: (CardType | null)[]; cap?: number; brains?: (Budget | null)[]; settled?: number; map?: MapTweak }
/** Variante de carte, pour tester un réglage sans modifier les fichiers. */
export interface MapTweak { map?: string; neutral?: Record<string, number>; region?: Record<string, number>; starts?: Record<number, string[][]> }
export interface Result { winner: number | null; by?: string; turns: number; hillsAt: number[][]; income5: number[]; orders: number; cycle0: number; /** Chances de victoire estimées de chaque joueur à l'arrêt de la partie. */ odds: number[] }

export function applyTweak(t: MapTweak) {
  const m = MAPS[t.map ?? DEFAULTS.mapId], at = (id: string) => m.territories.findIndex((x) => x.id === id);
  for (const [k, v] of Object.entries(t.neutral ?? {})) m.territories[at(k)].neutral = v;
  for (const [k, v] of Object.entries(t.region ?? {})) m.regions.find((r) => r.id === k)!.value = v;
  for (const [k, v] of Object.entries(t.starts ?? {})) (m.starts ??= {})[+k] = v.map((l) => l.map(at));
}
if (!isMainThread) parentPort!.on('message', ({ id, jobs, tweak }: { id: number; jobs: Job[]; tweak?: MapTweak }) => {
  if (tweak) applyTweak(tweak);
  parentPort!.postMessage({ id, res: jobs.map((j): Result => {
    chestOverride.table = j.loot ?? null;
    const g = playGame(j.genomes, j.seed, j.opts, j.factions, j.slots, j.cap, j.brains, j.settled);
    return { winner: g.state.winner, by: g.state.winBy, turns: g.turns, hillsAt: g.hillsAt, income5: g.incomeAt5, orders: g.orders, cycle0: g.state.cycle[0], odds: j.genomes.map((_, p) => outlook(g.state, p)) };
  }) });
});
let workers: Worker[] = [], next = 0;
const wait = new Map<number, (r: Result[]) => void>();
export async function runJobs(jobs: Job[], tweak?: MapTweak): Promise<Result[]> {
  if (!workers.length) workers = Array.from({ length: os.cpus().length }, () => { const w = new Worker(process.argv[1]); w.on('message', (m) => { wait.get(m.id)!(m.res); wait.delete(m.id); }); w.on('error', (e) => { throw e; }); return w; });
  const size = Math.max(1, Math.ceil(jobs.length / (workers.length * 16))), ps: Promise<Result[]>[] = [];
  for (let i = 0; i < jobs.length; i += size) ps.push(new Promise((ok) => { const id = next++; wait.set(id, ok); workers[(i / size) % workers.length].postMessage({ id, jobs: jobs.slice(i, i + size), tweak }); }));
  return (await Promise.all(ps)).flat();
}
export const closePool = () => { workers.forEach((w) => w.terminate()); workers = []; };
