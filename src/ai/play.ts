import { createGame, mapOf, resolveTurn, sanitize, viewFor, nextRandom, type FactionId, type GameState, type Orders, type Settings } from '../engine/engine';
import { botOrders, chooseMissing, type Genome } from './bot';
import { newMemory } from './memory';
import { outlook, thinkOrders, type Budget } from './think';

export interface GameLog { state: GameState; turns: number; hillsAt: number[][]; incomeAt5: number[]; orders: number }
/** Joue une partie complète entre IA. `brains` : budget de réflexion de chaque joueur, aucun = réflexe.
 * `settled` : dès qu'un joueur dépasse ces chances de victoire, la partie est jouée et finit en réflexe, bien plus vite. */
export function playGame(genomes: Genome[], seed: number, opts: Partial<Settings> = {}, factions?: FactionId[], slots?: number[], cap = 60, brains: (Budget | null)[] = [], settled = 2, watch?: (orders: (Orders | null)[], s: GameState) => void): GameLog {
  let s = createGame(genomes.length, seed, opts, factions, slots);
  const r = { rng: seed ^ 0x5bd1e995 }, rand = () => nextRandom(r);
  chooseMissing(s, rand);
  const minds = genomes.map((_, p) => newMemory(viewFor(s, p)));
  const hillsAt: number[][] = []; let incomeAt5: number[] = [], count = 0;
  while (s.winner === null && s.turn <= cap) {
    if (settled < 1 && brains.length && s.players.some((_, p) => outlook(s, p) > settled)) brains = [];
    const orders: (Orders | null)[] = genomes.map((g, p) => (s.players[p].alive ? sanitize(s, p, brains[p] ? thinkOrders(viewFor(s, p), brains[p]!, rand, minds[p], g) : botOrders(viewFor(s, p), g, rand)) : null));
    for (const o of orders) count += (o?.moves.length ?? 0) + (o?.deploy.length ?? 0);
    if (s.turn === 5) incomeAt5 = genomes.map((_, p) => (s.players[p].alive ? viewFor(s, p).income : 0));
    s = resolveTurn(s, orders, false).state; watch?.(orders, s);
    hillsAt.push(mapOf(s).hills.map((h) => s.owner[h]));
  }
  return { state: s, turns: s.turn, hillsAt, incomeAt5, orders: count };
}
