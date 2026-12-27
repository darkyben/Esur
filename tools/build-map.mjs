// Construit la carte de Bretagne : regroupe les communes réelles en territoires,
// calcule les adjacences et écrit src/engine/maps/bretagne.geo.json.
import fs from 'node:fs';
import { topology } from 'topojson-server';
import { mergeArcs, feature, mesh, neighbors } from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { SEEDS, SEA_LINKS } from './bretagne-seeds.mjs';

const root = new URL('..', import.meta.url).pathname;
const SRC = root + 'data/communes-bretagne.geojson';
if (!fs.existsSync(SRC)) { // contours IGN / INSEE (Licence Ouverte), via gregoiredavid/france-geojson
  fs.mkdirSync(root + 'data', { recursive: true });
  const r = await fetch('https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions/bretagne/communes-bretagne.geojson');
  if (!r.ok) throw new Error('téléchargement impossible : ' + r.status);
  fs.writeFileSync(SRC, await r.text());
}
const geo = JSON.parse(fs.readFileSync(SRC));

// Projection locale (équirectangulaire), unités ≈ 1000 de large.
const LAT0 = (48.1 * Math.PI) / 180, K = 232;
const proj = ([lon, lat]) => [(lon + 5.2) * Math.cos(LAT0) * K * 1.5, (48.95 - lat) * K * 1.5];
const mapCoords = (c) => (typeof c[0] === 'number' ? proj(c) : c.map(mapCoords));
for (const f of geo.features) f.geometry.coordinates = mapCoords(f.geometry.coordinates);

const ringArea = (r) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.coordinates);
const centroid = (g) => {
  let A = 0, x = 0, y = 0;
  for (const p of polys(g)) { const r = p[0]; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const c = r[j][0] * r[i][1] - r[i][0] * r[j][1]; A += c; x += (r[j][0] + r[i][0]) * c; y += (r[j][1] + r[i][1]) * c; } }
  return [x / (3 * A), y / (3 * A), Math.abs(A / 2)];
};

let topo = topology({ c: geo }, 1e5);
const geoms = topo.objects.c.geometries;
const nb = neighbors(geoms);
const cen = geo.features.map((f) => centroid(f.geometry));
const byName = new Map(geoms.map((g, i) => [g.properties.nom, i]));

const seeds = SEEDS.map((s) => {
  const i = byName.get(s.commune);
  if (i === undefined) throw new Error('commune inconnue ' + s.commune);
  return { ...s, i };
});

// Croissance multi-source sur le graphe des communes, avec poids ajustés pour équilibrer les surfaces.
const total = cen.reduce((a, c) => a + c[2], 0);
const weights = seeds.map(() => 1);
let owner;
function grow() {
  const dist = new Float64Array(geoms.length).fill(Infinity);
  const own = new Int32Array(geoms.length).fill(-1);
  const q = seeds.map((s, k) => { dist[s.i] = 0; own[s.i] = k; return [0, s.i]; });
  const done = new Uint8Array(geoms.length);
  while (q.length) {
    let b = 0; for (let k = 1; k < q.length; k++) if (q[k][0] < q[b][0]) b = k;
    const [d, u] = q.splice(b, 1)[0];
    if (done[u]) continue; done[u] = 1;
    for (const v of nb[u]) {
      const s = cen[seeds[own[u]].i];
      // distance à vol d'oiseau à la graine : formes compactes
      const nd = Math.max(d, Math.hypot(cen[v][0] - s[0], cen[v][1] - s[1]) * weights[own[u]]);
      if (nd < dist[v]) { dist[v] = nd; own[v] = own[u]; q.push([nd, v]); }
    }
  }
  return own;
}
for (let it = 0; it < 80; it++) {
  owner = grow();
  const a = seeds.map(() => 0);
  owner.forEach((o, i) => { if (o >= 0) a[o] += cen[i][2]; });
  a.forEach((v, k) => { const target = (total / seeds.length) * (seeds[k].size ?? 1); weights[k] *= Math.pow(v / target, 0.12); });
}
// Îles : rattachées au territoire le plus proche, sauf si elles sont elles-mêmes une graine.
owner.forEach((o, i) => {
  if (o >= 0) return;
  let best = -1, bd = Infinity;
  owner.forEach((p, j) => { if (p < 0 || j === i || !nb[j].length) return; const d = Math.hypot(cen[i][0] - cen[j][0], cen[i][1] - cen[j][1]); if (d < bd) { bd = d; best = p; } });
  owner[i] = ~best;
});
owner = Array.from(owner, (o) => (o < 0 ? ~o : o));

topo = presimplify(topo);
topo = simplify(topo, 1.1);

const n = seeds.length;
const objs = seeds.map((s, k) => ({ type: 'MultiPolygon', arcs: mergeArcs(topo, geoms.filter((_, i) => owner[i] === k)).arcs }));
const adj = seeds.map(() => new Set());
nb.forEach((l, u) => l.forEach((v) => { if (owner[u] !== owner[v]) { adj[owner[u]].add(owner[v]); } }));
const idx = new Map(seeds.map((s, k) => [s.id, k]));
for (const [a, b] of SEA_LINKS) { adj[idx.get(a)].add(idx.get(b)); adj[idx.get(b)].add(idx.get(a)); }

const r1 = (v) => Math.round(v * 10) / 10;
const pathOf = (coords, closed) => coords.map((ring) => 'M' + (closed ? ring.slice(0, -1) : ring).map((p) => r1(p[0]) + ' ' + r1(p[1])).join('L') + (closed ? 'Z' : '')).join('');

// Pôle d'inaccessibilité (grille) pour placer le jeton au milieu du plus gros polygone.
function pole(poly) {
  const xs = poly[0].map((p) => p[0]), ys = poly[0].map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = [0, 0, -1];
  for (let a = 1; a < 40; a++) for (let b = 1; b < 40; b++) {
    const x = x0 + ((x1 - x0) * a) / 40, y = y0 + ((y1 - y0) * b) / 40;
    let inside = false, d = Infinity;
    for (const r of poly) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j], [bx, by] = r[i];
      if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      const L = (bx - ax) ** 2 + (by - ay) ** 2 || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / L));
      d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
    }
    if (inside && d > best[2]) best = [x, y, d];
  }
  return best;
}

const out = { territories: [], borders: {}, coast: '', bbox: null };
let bb = [Infinity, Infinity, -Infinity, -Infinity];
objs.forEach((o, k) => {
  let ps = feature(topo, o).geometry.coordinates.map((p) => [p[0]]) // sans trous parasites
    .filter((p) => p[0].length > 3);
  ps.sort((a, b) => Math.abs(ringArea(b[0])) - Math.abs(ringArea(a[0])));
  ps = ps.filter((p, i) => i === 0 || Math.abs(ringArea(p[0])) > 9);
  for (const p of ps) for (const [x, y] of p[0]) bb = [Math.min(bb[0], x), Math.min(bb[1], y), Math.max(bb[2], x), Math.max(bb[3], y)];
  const [x, y, r] = pole(ps[0]);
  out.territories.push({ id: seeds[k].id, x: r1(x), y: r1(y), r: r1(r), adj: [...adj[k]].map((j) => seeds[j].id).sort(), d: ps.map((p) => pathOf(p, true)).join('') });
});
out.bbox = bb.map(r1);
const gc = { type: 'GeometryCollection', geometries: objs };
const reg = (o) => seeds[objs.indexOf(o)].region;
out.borders.region = pathOf(mesh(topo, gc, (a, b) => a !== b && reg(a) !== reg(b)).coordinates, false);
out.borders.inner = pathOf(mesh(topo, gc, (a, b) => a !== b && reg(a) === reg(b)).coordinates, false);
// Contour de chaque zone, et point le plus dégagé pour y poser son badge de bonus.
out.regions = {};
for (const rid of [...new Set(seeds.map((s) => s.region))]) {
  const ps = feature(topo, { type: 'MultiPolygon', arcs: mergeArcs(topo, geoms.filter((_, i) => seeds[owner[i]].region === rid)).arcs }).geometry.coordinates.map((p) => [p[0]]);
  ps.sort((a, b) => Math.abs(ringArea(b[0])) - Math.abs(ringArea(a[0])));
  const big = ps[0][0], xs = big.map((p) => p[0]), ys = big.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = [0, 0, -1];
  for (let a = 1; a < 60; a++) for (let b = 1; b < 60; b++) {
    const x = x0 + ((x1 - x0) * a) / 60, y = y0 + ((y1 - y0) * b) / 60;
    let inside = false, d = Infinity;
    for (let i = 0, j = big.length - 1; i < big.length; j = i++) { const [ax, ay] = big[j], [bx, by] = big[i]; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; d = Math.min(d, Math.hypot(x - bx, y - by) * 1.6); }
    for (const t of out.territories) d = Math.min(d, Math.hypot((x - t.x) * 0.75, y - t.y - 6));
    if (inside && d > best[2]) best = [x, y, d];
  }
  out.regions[rid] = { x: r1(best[0]), y: r1(best[1]), d: ps.filter((p, i) => !i || Math.abs(ringArea(p[0])) > 9).map((p) => pathOf(p, true)).join('') };
}
fs.mkdirSync(root + 'src/engine/maps', { recursive: true });
fs.writeFileSync(root + 'src/engine/maps/bretagne.geo.json', JSON.stringify(out));
for (const t of out.territories) console.log(t.id.padEnd(14), 'r=' + t.r, t.adj.join(' '));
console.log('bbox', out.bbox, 'octets', JSON.stringify(out).length);
