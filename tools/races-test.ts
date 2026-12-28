// Banc d'essai des races : un joueur avec la race contre trois sans, tous avec la même IA. 25 % = équilibré.
// node tools/run.mjs tools/races-test.ts <parties> <réflexe|plans,mondes,tours> <race,race…> [conquete|collines] [appris]
// « appris » : la race joue avec les poids trouvés par races-train.ts au lieu des poids communs.
import { isMainThread } from 'node:worker_threads';
import fs from 'node:fs';
import { genomeFor } from '../src/ai/genomes';
import type { Budget } from '../src/ai/think';
import { OFFERED, type GameMode } from '../src/engine/engine';
import { closePool, runJobs, type Job } from './pool';
import { race } from './races';

if (isMainThread) {
  const N = +process.argv[2], level = process.argv[3], names = process.argv[4].split(','), mode = (process.argv[5] ?? 'conquete') as GameMode;
  const [plans, worlds, depth] = level.split(',').map(Number), brain: Budget | null = level === 'réflexe' ? null : { plans, worlds, depth };
  const g = genomeFor(mode), file = 'docs/races.json', none = race('aucun');
  const learned = process.argv[6] === 'appris' ? JSON.parse(fs.readFileSync('docs/races-entrainement.json', 'utf8'))[mode] : null;
  for (const name of names) {
    const own = learned ? learned[name].genome : g;
    // Chaque tirage de départ est joué quatre fois, la race tournant sur les quatre places.
    const jobs: Job[] = Array.from({ length: N }, (_, i) => ({ genomes: [own, g, g, g], seed: 50021 + (i >> 2), slots: [0, 1, 2, 3].map((k) => (k + i) % 4), opts: { mode, mapId: OFFERED[(i >> 2) % OFFERED.length], creep: true, factions: true }, factions: [race(name), none, none, none], brains: [brain, brain, brain, brain], settled: 0.9 }));
    const t0 = Date.now(), r = await runJobs(jobs), rate = (x: typeof r) => x.filter((y) => y.winner === 0).length / x.length, w = rate(r);
    const res = { victoires: +(100 * w).toFixed(1), marge: +(196 * Math.sqrt((w * (1 - w)) / N)).toFixed(1), parties: N, tours: +(r.reduce((a, x) => a + x.turns, 0) / N).toFixed(1), sansVainqueur: r.filter((x) => x.winner === null).length, cartes: Object.fromEntries(OFFERED.map((m, k) => [m, +(100 * rate(r.filter((_, i) => (i >> 2) % OFFERED.length === k))).toFixed(0)])) };
    const all = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    ((all[mode] ??= {})[name] ??= {})[learned ? level + ' appris' : level] = res; fs.writeFileSync(file, JSON.stringify(all, null, 1));
    console.log(mode, name, level, JSON.stringify(res), ((Date.now() - t0) / 1000).toFixed(0) + 's');
  }
  closePool();
}
