// Compare rapidement des variantes de règles et de carte (départs, ordre de passage, durée).
import { isMainThread } from 'node:worker_threads';
import genome from '../src/ai/genome.collines.json';
import style2 from '../src/ai/genome.style2.json';
import { GENES, type Genome } from '../src/ai/bot';
import { closePool, runJobs, type Job, type MapTweak } from './pool';
import type { Settings } from '../src/engine/engine';
const G: Genome = { ...GENES, ...(genome.genome as Partial<Genome>) };
/** Plusieurs styles de jeu : l'équilibre ne doit pas dépendre d'une seule IA. */
export const STYLES: Genome[] = [G, { ...GENES }, G, { ...GENES, ...(style2.genome as Partial<Genome>) }];
export const perms = (n: number): number[][] => (n === 1 ? [[0]] : perms(n - 1).flatMap((p) => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)])));
export async function measure(count: number, N: number, tweak: MapTweak, opts: Partial<Settings> = {}) {
  const P = perms(count), jobs: Job[] = Array.from({ length: N }, (_, i) => ({ genomes: P[0].map(() => STYLES[Math.floor(i / P.length) % STYLES.length]), seed: i * 7919 + 3, slots: P[i % P.length], opts }));
  const r = await runJobs(jobs, tweak), sl = P[0].map(() => 0); let first = 0, hills = 0;
  r.forEach((x, i) => { if (x.winner === null) return; sl[jobs[i].slots![x.winner]]++; if (x.cycle0 === x.winner) first++; if (x.by === 'collines') hills++; });
  const len = r.map((x) => x.turns).sort((a, b) => a - b), pc = (k: number) => +((100 * k) / N).toFixed(1);
  return { slots: sl.map(pc), premier: pc(first), collines: pc(hills), med: len[N >> 1], p90: len[(N * 0.9) | 0] };
}
if (isMainThread && /[\\/]tune\.mjs$/.test(process.argv[1])) {
  const H = (n: number) => ({ arree: n, guerledan: n, broceliande: n });
  for (const order of ['cyclique', 'aleatoire'] as const) for (const h of [5, 8, 12]) console.log(order, 'colline', h, JSON.stringify(await measure(4, 2400, { map: 'bretagne', neutral: H(h) }, { mapId: 'bretagne', order })));
  closePool();
}
