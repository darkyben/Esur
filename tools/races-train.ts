// Apprend à jouer une race : cherche des poids propres à la race, contre trois joueurs sans race et sans entraînement.
// Le gain dit si le banc d'essai sous-estimait la race. « aucun » sert de repère : ce que l'entraînement rapporte à n'importe qui.
// node tools/run.mjs tools/races-train.ts <race,race…> [conquete|collines] [générations]
import { isMainThread } from 'node:worker_threads';
import fs from 'node:fs';
import { GENE_KEYS, type Genome } from '../src/ai/bot';
import { genomeFor } from '../src/ai/genomes';
import { OFFERED, type GameMode } from '../src/engine/engine';
import { closePool, runJobs, type Job } from './pool';
import { race } from './races';

if (isMainThread) {
  const mode = (process.argv[3] ?? 'conquete') as GameMode, gens = +(process.argv[4] ?? 8), base = genomeFor(mode), none = race('aucun'), file = 'docs/races-entrainement.json';
  let sd = 20261227; const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
  const jobs = (g: Genome, r: string, seed: number, n: number): Job[] => Array.from({ length: n }, (_, i) => ({ genomes: [g, base, base, base], seed: seed + (i >> 2), slots: [0, 1, 2, 3].map((k) => (k + i) % 4), opts: { mode, mapId: OFFERED[(i >> 2) % 4], creep: true, factions: true }, factions: [race(r), none, none, none] }));
  const rate = async (g: Genome, r: string, seed: number, n: number) => (100 * (await runJobs(jobs(g, r, seed, n))).filter((x) => x.winner === 0).length) / n;
  for (const r of process.argv[2].split(',')) {
    const L = 16, G = 160, E = 4; let mean = GENE_KEYS.map((k) => Math.log(Math.max(0.01, base[k]))), sig = mean.map(() => 0.5);
    const dec = (x: number[]) => Object.fromEntries(GENE_KEYS.map((k, i) => [k, +Math.exp(Math.min(5, Math.max(-5, x[i]))).toFixed(4)])) as Genome;
    for (let gen = 1; gen <= gens; gen++) {
      const xs = Array.from({ length: L }, (_, k) => (k ? mean.map((m, i) => m + sig[i] * gauss()) : mean.slice())), res = await runJobs(xs.flatMap((x) => jobs(dec(x), r, gen * 7001, G)));
      const best = xs.map((x, k) => ({ x, w: res.slice(k * G, (k + 1) * G).filter((y) => y.winner === 0).length })).sort((a, b) => b.w - a.w).slice(0, E).map((y) => y.x);
      const mu = mean.map((_, i) => best.reduce((a, x) => a + x[i], 0) / E);
      sig = sig.map((s, i) => Math.max(0.08, 0.6 * s + 0.4 * Math.sqrt(best.reduce((a, x) => a + (x[i] - mu[i]) ** 2, 0) / E) * 1.2)); mean = mean.map((m, i) => 0.3 * m + 0.7 * mu[i]);
    }
    // Mesure finale sur des parties jamais vues pendant l'entraînement.
    const g = dec(mean), before = await rate(base, r, 8e6, 2000), after = await rate(g, r, 8e6, 2000);
    const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}; (all[mode] ??= {})[r] = { avant: before, apres: after, parties: 2000, genome: g }; fs.writeFileSync(file, JSON.stringify(all, null, 1));
    console.log(mode, r, 'avant', before.toFixed(1), 'après', after.toFixed(1), '(±2)');
  }
  closePool();
}
