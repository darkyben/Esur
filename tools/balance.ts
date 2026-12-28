// Playtests IA : mesure l'équilibre des départs, des coffres et des peuples.
// npm run balance -- [parties par mesure] [cartes, séparées par des virgules]   → docs/equilibrage.json
import { isMainThread } from 'node:worker_threads';
import fs from 'node:fs';
import { genomeFor } from '../src/ai/genomes';
import { STYLES } from './tune';
import { CARD_TYPES, OFFERED, PLAYABLE, type FactionId, type Settings } from '../src/engine/engine';
import { closePool, runJobs, type Job, type MapTweak, type Result } from './pool';

const style = (i: number) => STYLES[Math.floor(i / 120) % STYLES.length];
const rot = (n: number, i: number) => Array.from({ length: n }, (_, k) => (k + i) % n);
/** Permutation déterministe mais variée : évite de figer les voisinages. */
const perm = (n: number, i: number) => { const a = rot(n, 0), out: number[] = []; let x = i; while (a.length) { out.push(a.splice(x % a.length, 1)[0]); x = Math.floor(x / (a.length + 1)); } return out; };
const pct = (k: number, n: number) => +((100 * k) / n).toFixed(1);
const ci = (p: number, n: number) => +(196 * Math.sqrt((p / 100) * (1 - p / 100) / n)).toFixed(1);

async function slots(count: number, N: number, tweak?: MapTweak, opts: Partial<Settings> = {}) {
  const jobs: Job[] = Array.from({ length: N }, (_, i) => ({ genomes: rot(count, 0).map(() => (opts.mode === 'conquete' ? genomeFor('conquete') : style(i))), seed: 31337 + i, slots: perm(count, i % 120), opts }));
  const res = await runJobs(jobs, tweak), win = rot(count, 0).map(() => 0); let first = 0, lead = 0, leadN = 0;
  res.forEach((r, i) => {
    if (r.winner === null) return;
    win[jobs[i].slots![r.winner]]++; if (r.cycle0 === r.winner) first++;
    const m = Math.max(...r.income5); if (r.income5.filter((x) => x === m).length === 1) { leadN++; if (r.income5[r.winner] === m) lead++; }
  });
  const len = res.map((r) => r.turns).sort((a, b) => a - b), n = res.length;
  return { win: win.map((w) => pct(w, n)), collines: pct(res.filter((r) => r.by === 'collines').length, n), elimination: pct(res.filter((r) => r.by === 'elimination').length, n), sansVainqueur: pct(res.filter((r) => r.winner === null).length, n), tours: { p10: len[n * 0.1 | 0], median: len[n >> 1], p90: len[n * 0.9 | 0] }, premierJoueur: pct(first, n), meneurTour5: pct(lead, leadN) , ordresParTour: +(res.reduce((a, r) => a + r.orders / r.turns / count, 0) / n).toFixed(1) } ;
}
if (isMainThread) {
  const N = +(process.argv[2] ?? 6000), only = process.argv[3]?.split(',') ?? OFFERED;
  const out: any = { parties: 0, marge: ci(25, N), cartes: {} };
  for (const mapId of only) {
    out.cartes[mapId] = {};
    for (const c of [2, 3, 4, 5]) { const r = await slots(c, N, undefined, { mapId }); out.cartes[mapId][c] = r; out.parties += N; console.log(mapId, c, 'joueurs', JSON.stringify(r)); }
    // La partie proposée par défaut : conquête avec creeps.
    out.cartes[mapId].conqueteCreeps = await slots(4, N, undefined, { mapId, mode: 'conquete', creep: true }); out.parties += N; console.log(mapId, 'conquête + creeps', JSON.stringify(out.cartes[mapId].conqueteCreeps));
    out.cartes[mapId].conquete = await slots(4, N, undefined, { mapId, mode: 'conquete' }); out.parties += N; console.log(mapId, 'conquête', JSON.stringify(out.cartes[mapId].conquete));
  }
  // Butins : quatre joueurs, chacun ne reçoit qu'un seul type de butin. Les coffres viennent des creeps : sans eux, la mesure serait vide.
  out.butins = {};
  for (const mode of ['conquete', 'collines'] as const) for (const [level, brain, n] of [['réflexe', null, N * 3], ['réflexion', { plans: 16, worlds: 1, depth: 2 }, Math.ceil(N / 4)]] as const) {
    const win: Record<string, number> = {}, play: Record<string, number> = {};
    const jobs: Job[] = Array.from({ length: n }, (_, i) => ({ genomes: [0, 1, 2, 3].map(() => (mode === 'conquete' || brain ? genomeFor(mode) : style(i))), seed: 777 + i, slots: perm(4, i % 24), loot: perm(CARD_TYPES.length, i * 101).slice(0, 4).map((k) => CARD_TYPES[k]), opts: { mode, mapId: only[Math.floor(i / 120) % only.length], creep: true }, ...(brain ? { brains: [brain, brain, brain, brain], settled: 0.9 } : {}) }));
    (await runJobs(jobs)).forEach((r, i) => { jobs[i].loot!.forEach((l) => (play[l!] = (play[l!] ?? 0) + 1)); if (r.winner !== null) { const l = jobs[i].loot![r.winner]!; win[l] = (win[l] ?? 0) + 1; } });
    (out.butins[mode] ??= {})[level] = { ...Object.fromEntries(CARD_TYPES.map((c) => [c, pct(win[c] ?? 0, play[c])])), marge: ci(25, (n * 4) / CARD_TYPES.length), parties: n }; out.parties += n; console.log('butins', mode, level, JSON.stringify(out.butins[mode][level]));
  }
  // Peuples : un joueur avec peuple contre trois sans
  out.peuples = {};
  for (const f of ['aucun', ...PLAYABLE] as FactionId[]) {
    const js: Job[] = Array.from({ length: N }, (_, i) => ({ genomes: [0, 1, 2, 3].map(() => style(i)), seed: 4242 + i, slots: perm(4, i % 24), opts: { factions: true }, factions: [f, 'aucun', 'aucun', 'aucun'] }));
    const rs: Result[] = await runJobs(js); out.peuples[f] = pct(rs.filter((r) => r.winner === 0).length, N); out.parties += N;
  }
  console.log('peuples', out.peuples, 'marge ±', out.marge);
  fs.mkdirSync('docs', { recursive: true }); fs.writeFileSync('docs/equilibrage.json', JSON.stringify(out, null, 1)); closePool();
}
