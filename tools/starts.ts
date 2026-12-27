// Cherche des départs équitables pour N joueurs parmi toutes les paires voisines assez loin des collines.
// node tools/run.mjs tools/starts.ts <nb joueurs> [secondes] [graine]
import { isMainThread } from 'node:worker_threads';
import { distances } from '../src/ai/bot';
import { MAPS } from '../src/engine/engine';
import { closePool } from './pool';
import { measure } from './tune';
if (isMainThread) {
  const c = +(process.argv[2] ?? 3), secs = +(process.argv[3] ?? 50); let sd = +(process.argv[4] ?? 5);
  const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, m = MAPS.bretagne, D = distances(m), id = (t: number) => m.territories[t].id;
  const far = (t: number) => Math.min(...m.hills.map((h) => D[t][h]));
  const pairs = m.territories.flatMap((t, a) => t.adj.filter((b) => a < b && far(a) + far(b) >= 3 && far(a) > 0 && far(b) > 0 && m.territories[b].region === t.region).map((b) => [a, b]));
  const gap = (p: number[], q: number[]) => Math.min(...p.flatMap((a) => q.map((b) => D[a][b])));
  const min = c <= 2 ? 5 : c === 3 ? 4 : c === 4 ? 3 : 2, seen = new Set<string>(), out: { e: number; s: number[][]; slots: number[]; med: number }[] = [], t0 = Date.now();
  const test = async (s: number[][], n: number) => { const r = await measure(c, n, { starts: { [c]: s.map((p) => p.map(id)) } }); return { e: Math.max(...r.slots.map((x) => Math.abs(x - 100 / c))), s, slots: r.slots, med: r.med }; };
  for (let tries = 0; Date.now() - t0 < secs * 1000 && tries < 1e5; tries++) {
    const s: number[][] = []; for (let k = 0; k < 60 && s.length < c; k++) { const p = pairs[Math.floor(rnd() * pairs.length)]; if (s.every((q) => gap(p, q) >= min)) s.push(p); }
    s.sort((a, b) => a[0] - b[0]); const key = JSON.stringify(s); if (s.length < c || seen.has(key)) continue; seen.add(key);
    out.push(await test(s, 240));
  }
  out.sort((a, b) => a.e - b.e); const top = []; for (const o of out.slice(0, 8)) top.push(await test(o.s, 1800));
  top.sort((a, b) => a.e - b.e); console.log(c, 'joueurs,', out.length, 'combinaisons'); for (const o of top.slice(0, 4)) console.log(o.e.toFixed(1), JSON.stringify(o.slots), 'médiane', o.med, JSON.stringify(o.s.map((p) => p.map(id)))); closePool();
}
