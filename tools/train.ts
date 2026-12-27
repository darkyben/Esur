// Entraîne l'IA par auto-jeu : stratégie d'évolution (CEM à covariance diagonale) contre un vivier d'anciennes versions.
// npm run train -- [générations] [collines|conquete]
import { isMainThread } from 'node:worker_threads';
import fs from 'node:fs';
import { GENES, GENE_KEYS, type Genome } from '../src/ai/bot';
import { closePool, runJobs, type Job } from './pool';
import type { GameMode } from '../src/engine/engine';

if (isMainThread) {
  const gens = +(process.argv[2] ?? 120), mode = (process.argv[3] ?? 'collines') as GameMode;
  const file = `src/ai/genome.${mode}.json`, opts = { mode };
  let sd = 987654321; const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647;
  const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const start: Genome = fs.existsSync(file) ? { ...GENES, ...JSON.parse(fs.readFileSync(file, 'utf8')).genome } : { ...GENES };
  const enc = (g: Genome) => GENE_KEYS.map((k) => Math.log(Math.max(0.01, g[k])));
  const dec = (x: number[]) => Object.fromEntries(GENE_KEYS.map((k, i) => [k, +Math.exp(Math.min(4, Math.max(-5, x[i]))).toFixed(4)])) as Genome;
  let mean = enc(start), sig = mean.map(() => 0.45);
  const pool: Genome[] = [{ ...GENES }, start], LAMBDA = 24, GAMES = 320, ELITE = 7;
  const perms = [[0, 1, 2, 3], [1, 2, 3, 0], [2, 3, 0, 1], [3, 0, 1, 2]];
  /** Taux de victoire de g contre trois adversaires du vivier, à chaque emplacement. */
  const jobsFor = (g: Genome, seed0: number, n: number, foes: Genome[]): Job[] => Array.from({ length: n }, (_, i) => {
    const s = seed0 + (i >> 2), f = (k: number) => foes[(s * 7 + k * 13) % foes.length];
    return { genomes: [g, f(0), f(1), f(2)], seed: s, slots: perms[i % 4], opts, cap: 50 };
  });
  const rate = async (g: Genome, foes: Genome[], n = 4000) => { const r = await runJobs(jobsFor(g, 9e6, n, foes)); return r.filter((x) => x.winner === 0).length / n; };
  let games = 0; const curve: { gen: number; vsInitial: number }[] = [];
  curve.push({ gen: 0, vsInitial: await rate(dec(mean), [GENES]) });
  for (let gen = 1; gen <= gens; gen++) {
    const xs = Array.from({ length: LAMBDA }, (_, k) => (k === 0 ? mean.slice() : mean.map((m, i) => m + sig[i] * gauss())));
    const foes = [...pool.slice(-5), pool[Math.floor(rnd() * pool.length)]];
    const res = await runJobs(xs.flatMap((x) => jobsFor(dec(x), gen * 10007, GAMES, foes)));
    games += res.length;
    const fit = xs.map((_, k) => res.slice(k * GAMES, (k + 1) * GAMES).reduce((a, r) => a + (r.winner === 0 ? 1 : 0), 0) / GAMES);
    const best = fit.map((f, k) => [f, k]).sort((a, b) => b[0] - a[0]).slice(0, ELITE).map((e) => xs[e[1]]);
    mean = mean.map((m, i) => 0.3 * m + 0.7 * (best.reduce((a, x) => a + x[i], 0) / ELITE));
    sig = sig.map((s, i) => { const mu = best.reduce((a, x) => a + x[i], 0) / ELITE; return Math.max(0.05, 0.6 * s + 0.4 * Math.sqrt(best.reduce((a, x) => a + (x[i] - mu) ** 2, 0) / ELITE) * 1.15); });
    if (gen % 5 === 0) pool.push(dec(mean));
    if (gen % 10 === 0) { const v = await rate(dec(mean), [GENES]); curve.push({ gen, vsInitial: v }); console.log(`gén ${gen}  contre l'IA de départ ${(v * 100).toFixed(1)} %  (hasard = 25 %)`); }
  }
  const genome = dec(mean);
  fs.writeFileSync(file, JSON.stringify({ genome, trainedGames: games, generations: gens, curve, vsPool: await rate(genome, pool.slice(0, -1)) }, null, 1));
  console.log(genome, 'parties', games); closePool();
}
