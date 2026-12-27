// Recherche locale : ajuste neutres, bonus de zones et départs pour égaliser les chances de chaque emplacement.
// node tools/run.mjs tools/autotune.ts [secondes] [graine]
import { isMainThread } from 'node:worker_threads';
import { MAPS } from '../src/engine/engine';
import { closePool, type MapTweak } from './pool';
import { measure } from './tune';
if (isMainThread && process.argv[1].includes('autotune')) {
  const secs = +(process.argv[2] ?? 50); let sd = +(process.argv[3] ?? 7);
  const rnd = () => (sd = (sd * 48271) % 2147483647) / 2147483647, pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const m = MAPS.bretagne, id = (t: number) => m.territories[t].id;
  const cur: Required<MapTweak> = { neutral: Object.fromEntries(m.territories.map((t) => [t.id, t.neutral])), region: Object.fromEntries(m.regions.map((r) => [r.id, r.value])), starts: { 4: m.starts[4].map((s) => s.map(id)) } };
  const alt: Record<number, string[][]> = { 0: [['iroise', 'brest'], ['iroise', 'lesneven'], ['brest', 'lesneven'], ['iroise', 'leon']], 1: [['quimper', 'douarnenez'], ['concarneau', 'quimper'], ['douarnenez', 'concarneau']], 2: [['saintmalo', 'combourg'], ['saintmalo', 'dinan'], ['dinan', 'combourg']], 3: [['vitre', 'fougeres'], ['vitre', 'rennes'], ['vitre', 'bain'], ['redon', 'bain'], ['muzillac', 'redon']] };
  const score = async (t: MapTweak, n: number) => { const r = await measure(4, n, t); return { r, s: r.slots.reduce((a, x) => a + (x - 25) ** 2, 0) + Math.max(0, r.med - 17) * 12 + Math.max(0, 12 - r.med) * 12 }; };
  let best = await score(cur, 1200); console.log('départ', best.s.toFixed(0), JSON.stringify(best.r));
  const t0 = Date.now(); let n = 0;
  while (Date.now() - t0 < secs * 1000) {
    const c = structuredClone(cur), x = rnd();
    if (x < 0.5) { const t = pick(Object.keys(c.neutral)), hill = ['arree', 'guerledan', 'broceliande'].includes(t); c.neutral[t] = Math.max(hill ? 5 : 1, Math.min(hill ? 9 : 4, c.neutral[t] + pick([-1, 1]))); }
    else if (x < 0.75) { const r = pick(m.regions); c.region[r.id] = Math.max(r.members.length - 2, Math.min(r.members.length, c.region[r.id] + pick([-1, 1]))); }
    else { const s = Math.floor(rnd() * 4); c.starts[4][s] = pick(alt[s]); }
    const r = await score(c, 1200); n++;
    if (r.s < best.s) { const chk = await score(c, 2400); if (chk.s < best.s) { best = chk; Object.assign(cur, c); console.log(n, best.s.toFixed(0), JSON.stringify(best.r)); } }
  }
  const d = { neutral: Object.fromEntries(Object.entries(cur.neutral).filter(([k, v]) => v !== m.territories.find((t) => t.id === k)!.neutral)), region: Object.fromEntries(Object.entries(cur.region).filter(([k, v]) => v !== m.regions.find((r) => r.id === k)!.value)), starts: cur.starts };
  console.log(n, 'essais', JSON.stringify(d)); closePool();
}
