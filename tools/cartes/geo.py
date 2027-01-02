"""Outils communs aux grandes cartes : contours publics -> régions d'LASTOMBÉ (contours partagés, jetons, badges).

Dépendances : pip install shapely numpy. Hors ligne, à lancer seulement pour refaire une carte.
"""
import heapq, json, math, os, re, unicodedata, urllib.request
from collections import defaultdict
import numpy as np
import shapely, shapely.ops
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, shape
from shapely.ops import unary_union

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))


def slug(s):
    s = unicodedata.normalize('NFD', s.replace('œ', 'oe').replace('Œ', 'Oe')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def polys(g):
    if g.is_empty: return []
    if g.geom_type == 'Polygon': return [g]
    return [p for h in getattr(g, 'geoms', []) for p in polys(h)]


def multi(ps): return ps[0] if len(ps) == 1 else MultiPolygon(ps)


def fetch(name, url):
    p = os.path.join(ROOT, 'data', name)
    if not os.path.exists(p):
        os.makedirs(os.path.dirname(p), exist_ok=True)
        urllib.request.urlretrieve(url, p)
    return p


def topo_cells(path, obj):
    """Lit un TopoJSON sans dépendance : liste de (propriétés + id, géométrie)."""
    t = json.load(open(path)); tr = t.get('transform'); arcs = []
    for a in t['arcs']:
        x = y = 0; out = []
        for p in a:
            if tr:
                x += p[0]; y += p[1]; out.append((x * tr['scale'][0] + tr['translate'][0], y * tr['scale'][1] + tr['translate'][1]))
            else: out.append((p[0], p[1]))
        arcs.append(out)

    def ring(ids):
        r = []
        for i in ids:
            a = arcs[i] if i >= 0 else arcs[~i][::-1]
            r += a[1:] if r else a
        return r
    res = []
    for g in t['objects'][obj]['geometries']:
        if g.get('type') is None: continue
        ps = [g['arcs']] if g['type'] == 'Polygon' else g['arcs']
        pp = [Polygon(ring(p[0]), [ring(h) for h in p[1:] if len(ring(h)) > 3]) for p in ps if len(ring(p[0])) > 3]
        pp = [q for p in pp for q in polys(p if p.is_valid else shapely.make_valid(p))]
        res.append(({**g.get('properties', {}), 'id': g.get('id')}, multi(pp)))
    return res


def neighbours(cells):
    """Voisinage par frontière commune : liste de {voisin: longueur}."""
    tree = STRtree(cells); nb = [dict() for _ in cells]
    for i, j in zip(*tree.query(cells, predicate='intersects')):
        if i < j:
            L = cells[i].intersection(cells[j]).length
            if L > 1e-6: nb[i][int(j)] = nb[j][int(i)] = L
    return nb


def grow(cells, nb, seeds, size=None, rounds=80, fixed=None):
    """Croissance multi-source sur le graphe des cellules ; les poids s'ajustent pour égaliser les surfaces."""
    c = np.array([[g.centroid.x, g.centroid.y] for g in cells]); area = np.array([g.area for g in cells])
    size = size or [1] * len(seeds); w = [1.0] * len(seeds); own = None
    target = area.sum() / sum(size)
    for _ in range(rounds):
        dist = [math.inf] * len(cells); own = [-1] * len(cells); q = []
        for k, s in enumerate(seeds): dist[s] = 0; own[s] = k; q.append((0, s))
        done = set()
        while q:
            d, u = heapq.heappop(q)
            if u in done: continue
            done.add(u); o = own[u]; s = c[seeds[o]]
            for v in nb[u]:
                nd = max(d, math.hypot(c[v][0] - s[0], c[v][1] - s[1]) * w[o])
                if nd < dist[v] and v not in done: dist[v] = nd; own[v] = o; heapq.heappush(q, (nd, v))
        a = [0.0] * len(seeds)
        for i, o in enumerate(own):
            if o >= 0: a[o] += area[i]
        w = [min(2.2, max(.55, x * (a[k] / (target * size[k])) ** 0.12)) for k, x in enumerate(w)]
    return own


def pole(p):
    line = shapely.maximum_inscribed_circle(p, tolerance=0.3)
    (x, y), _ = line.coords
    return x, y, line.length


def r1(v): return str(round(v))


def path(g):
    out = []
    for p in polys(g):
        xs = [(r1(x), r1(y)) for x, y in list(p.exterior.coords)[:-1]]
        xs = [q for i, q in enumerate(xs) if q != xs[i - 1]]
        out.append('M' + 'L'.join(f'{x} {y}' for x, y in xs) + 'Z')
    return ''.join(out)


def crumbs(g, keep):
    ps = sorted(polys(g), key=lambda p: -p.area)
    return multi([Polygon(p.exterior) for i, p in enumerate(ps) if i == 0 or p.area > keep])


def build(name, terr, zones, shapes, links=None, sea=(), tol=1.4, keep=18, river=4.0, touch=6.0):
    """Écrit src/engine/maps/<name>.geo.json. terr : [(id, nom, zone)] ; zones : [(id, nom, bonus, couleur ou None)].

    links : graphe imposé {id: {voisins}}. Deux régions qui se touchent sans être liées sont séparées par un bras d'eau ;
    deux régions liées sans se toucher reçoivent un pont (seaLinks). Sans links, le contact fait la liaison.
    """
    ids = [t[0] for t in terr]; zone_of = [t[2] for t in terr]
    n = len(ids); assert len(set(ids)) == n
    at = {s: i for i, s in enumerate(ids)}
    g = [shapely.set_precision(s, 1e-4) for s in shapes]
    g = [multi([q for q in polys(x) if q.area > keep / 4] or [max(polys(x), key=lambda q: q.area)]) for x in g]
    g = [s if s.is_valid else shapely.make_valid(s) for s in shapely.coverage_simplify(np.array(g, dtype=object), tol)]
    nb = neighbours(g)
    sea = {tuple(sorted((at[a], at[b]))) for a, b in sea}
    if links is None:
        adj = [{j for j, L in m.items() if L > touch} for m in nb]
        for i in range(n): # au moins un voisin quand le contact est court
            if not adj[i] and nb[i]: j = max(nb[i], key=nb[i].get); adj[i].add(j)
        for i in range(n):
            for j in adj[i]: adj[j].add(i)
    else:
        adj = [{at[b] for b in links[a]} for a in ids]
        cut = defaultdict(list)
        for i in range(n):
            for j in nb[i]:
                if i < j and j not in adj[i]:
                    band = g[i].intersection(g[j]).buffer(river / 2, cap_style='flat', join_style='mitre')
                    cut[i].append(band); cut[j].append(band)
        for i, b in cut.items():
            h = g[i].difference(unary_union(b)); big = max(polys(h), key=lambda p: p.area)
            g[i] = multi([p for p in polys(h) if p is big or p.area > keep * 3])
        for i in range(n):
            for j in adj[i]:
                if i < j and nb[i].get(j, 0) < touch: sea.add((i, j))
    for a, b in sea: adj[a].add(b); adj[b].add(a)
    g = [crumbs(s, keep) for s in g]
    T = []
    for i in range(n):
        x, y, r = pole(max(polys(g[i]), key=lambda p: p.area))
        T.append({'id': ids[i], 'name': terr[i][1], 'zone': zone_of[i], 'x': round(x, 1), 'y': round(y, 1), 'r': round(r, 1), 'adj': sorted(adj[i]), 'd': path(g[i])})
    R = {}
    for z, zn, val, col in zones:
        m = [i for i in range(n) if zone_of[i] == z]
        # une zone coupée par une rivière garde un contour par rive
        u = crumbs(unary_union([g[i].buffer(0.02) for i in m]), keep); big = max(polys(u), key=lambda p: p.area)
        x0, y0, x1, y1 = big.bounds; best = (-1, 0, 0); shapely.prepare(big); edge = big.exterior
        for a in range(1, 60):
            for b in range(1, 60):
                x, y = x0 + (x1 - x0) * a / 60, y0 + (y1 - y0) * b / 60; p = Point(x, y)
                if not big.contains(p): continue
                d = min(min(math.hypot((x - T[i]['x']) * .75, y - T[i]['y'] - 6) for i in m), edge.distance(p) * 1.6)
                if d > best[0]: best = (d, x, y)
        R[z] = {'name': zn, 'value': val, **({'color': col} if col else {}), 'x': round(best[1], 1), 'y': round(best[2], 1), 'd': path(u)}
    bb = shapely.total_bounds(np.array(g, dtype=object))
    out = {'bbox': [round(float(v), 1) for v in bb], 'territories': T, 'regions': [{'id': z, **r} for z, r in R.items()], 'seaLinks': sorted(map(list, sea))}
    f = os.path.join(ROOT, 'src/engine/maps', name + '.geo.json')
    json.dump(out, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
    pts = [t['d'].count('L') + 1 for t in T]; rs = sorted(t['r'] for t in T)
    # contrôle : un seul bloc
    seen, st = {0}, [0]
    while st:
        for v in adj[st.pop()]:
            if v not in seen: seen.add(v); st.append(v)
    print(f'{name}: {n} régions, {len(R)} zones, {len(sea)} liaisons par mer ou pont, {sum(pts) // n} points par région (max {max(pts)}), '
          f'rayons {rs[0]} / {rs[n // 2]} / {rs[-1]}, {os.path.getsize(f) // 1024} Ko, relié : {len(seen) == n}')
    return out


def preview(out, svg):
    """Aperçu SVG, pour contrôler à l'œil."""
    x0, y0, x1, y1 = out['bbox']; T = out['territories']; z = {r['id']: i for i, r in enumerate(out['regions'])}
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0 - 20} {y0 - 20} {x1 - x0 + 40} {y1 - y0 + 40}" style="background:#cde">']
    for t in T: s.append(f'<path d="{t["d"]}" fill="hsl({z[t["zone"]] * 137 % 360} 60% 70%)" stroke="#333" stroke-width="1"/>')
    for r in out['regions']: s.append(f'<path d="{r["d"]}" fill="none" stroke="#000" stroke-width="3"/>')
    for a, b in out['seaLinks']: s.append(f'<path d="M{T[a]["x"]} {T[a]["y"]}L{T[b]["x"]} {T[b]["y"]}" stroke="red" stroke-width="3" stroke-dasharray="6"/>')
    for t in T: s.append(f'<text x="{t["x"]}" y="{t["y"]}" font-size="{max(4, min(11, t["r"] * .6))}" text-anchor="middle">{t["name"]}</text>')
    for r in out['regions']: s.append(f'<rect x="{r["x"] - 6}" y="{r["y"] - 6}" width="12" height="12" fill="red"/><text x="{r["x"]}" y="{r["y"] + 4}" font-size="11" fill="#fff" text-anchor="middle">{r["value"]}</text>')
    open(svg, 'w').write(''.join(s) + '</svg>')


def read_map(file):
    """Lit un relevé : une ligne par zone « Zone=bonus: Région v v; Région v… » (v : numéros des voisines plus loin dans la liste)."""
    N, Z, E = [], [], []
    for line in open(os.path.join(os.path.dirname(__file__), file)):
        if not line.strip(): continue
        head, body = line.strip().split(': ', 1); zone, val = head.rsplit('=', 1); Z.append((zone, int(val)))
        for part in body.split(';'):
            t = part.split(); k = len(t)
            while k and t[k - 1].isdigit(): k -= 1
            E += [(len(N), int(v)) for v in t[k:]]; N.append((' '.join(t[:k]), zone))
    return N, Z, E


def fetch_npm(pkg, ver, member):
    import tarfile
    f = fetch(f'{pkg}-{ver}.tgz', f'https://registry.npmjs.org/{pkg}/-/{pkg}-{ver}.tgz')
    out = os.path.join(ROOT, 'data', f'{pkg}-{os.path.basename(member)}')
    if not os.path.exists(out): open(out, 'wb').write(tarfile.open(f).extractfile(member).read())
    return out


def refine(cells, nb, own, seeds, E, k, target, steps=160000, seed=1, hot=1.2, quiet=False):
    """Recuit : déplace des cellules de bord pour que les contacts entre régions suivent le graphe voulu, sans casser une région."""
    import random
    rnd = random.Random(seed); link = {(a, b) for a, b in E} | {(b, a) for a, b in E}; own = list(own); fixed = set(seeds)
    area = [0.0] * k; per = defaultdict(float); touch = defaultdict(int)
    A = [c.area for c in cells]; mem = [set() for _ in range(k)]
    for i, o in enumerate(own):
        if o < 0: continue
        area[o] += A[i]; mem[o].add(i)
        for j in nb[i]:
            if own[j] >= 0 and own[j] != o: touch[o, own[j]] += 1
    cost = lambda a, b, t: (1.0 if t and (a, b) not in link else 6.0 if not t and (a, b) in link else 0.0)
    ar = lambda o, v: 2.5 * abs(math.log(max(v, 1e-9) / target[o])) ** 2
    mean = sum(sum(m.values()) for m in nb) / max(1, sum(len(m) for m in nb))

    def splits(i, o):
        near = [j for j in nb[i] if own[j] == o]
        if len(near) < 2: return not near
        seen = {near[0]}; st = [near[0]]
        while st:
            u = st.pop()
            for v in nb[u]:
                if v != i and own[v] == o and v not in seen: seen.add(v); st.append(v)
            if all(j in seen for j in near): return False
        return True
    border = [i for i in range(len(cells)) if nb[i] and own[i] >= 0 and i not in fixed]
    for s in range(steps):
        T = hot * (1 - s / steps) ** 2 + 0.02; i = rnd.choice(border); o = own[i]
        opt = {own[j] for j in nb[i] if own[j] >= 0} - {o}
        if not opt: continue
        p = rnd.choice(sorted(opt)); d = ar(o, area[o] - A[i]) + ar(p, area[p] + A[i]) - ar(o, area[o]) - ar(p, area[p])
        ch = defaultdict(int); L = 0.0
        for j, l in nb[i].items():
            q = own[j]
            if q < 0: continue
            if q != o: ch[min(o, q), max(o, q)] -= 1
            if q != p: ch[min(p, q), max(p, q)] += 1
            L += (q == o) * l - (q == p) * l
        d += .35 * L / mean
        for (a, b), c in ch.items():
            if c: t0 = touch[a, b]; d += cost(a, b, t0 + c > 0) - cost(a, b, t0 > 0)
        if d > 0 and rnd.random() >= math.exp(-d / T): continue
        if splits(i, o): continue
        for (a, b), c in ch.items(): touch[a, b] += c; touch[b, a] = touch[a, b]
        own[i] = p; area[o] -= A[i]; area[p] += A[i]
    bad = [(a, b) for (a, b), t in touch.items() if a < b and t > 0 and (a, b) not in link]; miss = [(a, b) for a, b in E if touch[a, b] <= 0]
    if not quiet: print(f'contacts : {len(E) - len(miss)} liaisons sur {len(E)} obtenues par contact, {len(bad)} contacts à séparer')
    return own, bad, miss


def fit(cells, nb, own, seeds, E, k, target, rounds=10, steps=50000, seed=1, reach=7, quick=60000):
    """Alterne recuits et passages forcés : quand deux régions liées sont proches sans se toucher, un couloir de cellules les relie."""
    own, bad, miss = refine(cells, nb, own, seeds, E, k, target, quick, seed, quiet=True); best = (len(miss) + .3 * len(bad), own, bad, miss); S = set(seeds)
    for r in range(rounds):
        own = list(best[1])
        for a, b in best[3]:
            if (r + a + b) % 3 == 0 and r: continue # tout forcer d'un coup se neutralise
            prev = {i: None for i, o in enumerate(own) if o == a}; layer = list(prev); hit = None
            for _ in range(reach):
                nxt = []
                for u in layer:
                    for v in nb[u]:
                        if v in prev or v in S and own[v] != b: continue
                        prev[v] = u; nxt.append(v)
                        if own[v] == b: hit = v; break
                    if hit is not None: break
                if hit is not None: break
                layer = nxt
            if hit is None: continue
            u = prev[hit]
            while u is not None and own[u] != a: own[u] = a; u = prev[u]
        # une région coupée garde le morceau de sa graine ; le reste est rendu aux voisines
        keep = set()
        for o, s in enumerate(seeds):
            st = [s]; keep.add(s)
            while st:
                for v in nb[st.pop()]:
                    if own[v] == o and v not in keep: keep.add(v); st.append(v)
        lost = [i for i, o in enumerate(own) if o >= 0 and i not in keep]
        while lost:
            rest = []
            for i in lost:
                q = [own[j] for j in nb[i] if j in keep]
                if q: own[i] = max(set(q), key=q.count); keep.add(i)
                else: rest.append(i)
            if len(rest) == len(lost): break
            lost = rest
        own, bad, miss = refine(cells, nb, own, seeds, E, k, target, steps, seed + r, hot=.5, quiet=True); e = len(miss) + .3 * len(bad)
        if e <= best[0]: best = (e, own, bad, miss)
    print(f'contacts : {len(E) - len(best[3])} liaisons sur {len(E)} obtenues par contact, {len(best[2])} contacts à séparer')
    return best[1:]


def _fit(a): return fit(*a[0], seed=a[1])


def fit_best(*args, seeds=(1, 2, 3, 4)):
    """Plusieurs recuits en parallèle, on garde le meilleur."""
    from multiprocessing import Pool
    with Pool() as p: R = p.map(_fit, [(args, s) for s in seeds])
    return min(R, key=lambda r: len(r[2]) + .3 * len(r[1]))


def cartogram(geoms, target, rounds=12, near=1.0):
    """Déforme la carte sans changer les contacts (Dougenik) pour approcher les surfaces voulues."""
    A = np.array([g.area for g in geoms]); target = np.asarray(target, float) * A.sum() / np.sum(target)
    for _ in range(rounds):
        A = np.array([g.area for g in geoms]); C = np.array([[g.centroid.x, g.centroid.y] for g in geoms])
        R = np.sqrt(A / math.pi); M = np.sqrt(target / math.pi) - R; err = np.mean(np.maximum(A, target) / np.minimum(A, target)); f = near / (1 + err)

        def move(P):
            out = np.empty_like(P)
            for s in range(0, len(P), 4000):
                D = P[s:s + 4000, None, :] - C[None]; d = np.maximum(np.hypot(D[..., 0], D[..., 1]), 1e-9)
                F = np.where(d > R, M * R / d, M * (d / R) ** 2 * (4 - 3 * d / R))
                out[s:s + 4000] = P[s:s + 4000] + f * np.sum((F / d)[..., None] * D, axis=1)
            return out
        geoms = list(shapely.transform(np.array(geoms, dtype=object), move))
    A = np.array([g.area for g in geoms]); print(f'cartogramme : écart moyen des surfaces x{np.mean(np.maximum(A, target) / np.minimum(A, target)):.2f}')
    return [g if g.is_valid else shapely.make_valid(g) for g in geoms]


def subdivide(cells, amax, seed=3):
    """Coupe les grandes cellules en morceaux (Voronoï), pour donner du jeu au tracé des régions. Garde une couverture sans trou."""
    rng = np.random.default_rng(seed); lines = [c.boundary for c in cells]
    for c in cells:
        for p in polys(c):
            n = int(p.area / amax) + 1
            if n < 2: continue
            x0, y0, x1, y1 = p.bounds; q = []
            while len(q) < n * 3:
                a = Point(rng.uniform(x0, x1), rng.uniform(y0, y1))
                if p.contains(a): q.append(a)
            # trois passes de Lloyd : morceaux compacts
            q = q[:n]
            for _ in range(3): q = [g.intersection(p).centroid for g in shapely.voronoi_polygons(shapely.MultiPoint(q), extend_to=p).geoms] if n > 1 else q
            lines += [e.intersection(p) for e in polys_edges(shapely.voronoi_polygons(shapely.MultiPoint(q), extend_to=p))]
    net = shapely.union_all(shapely.set_precision(np.array([l for l in lines if not l.is_empty], dtype=object), 1e-3))
    land = shapely.union_all(np.array(cells, dtype=object)); shapely.prepare(land)
    return [g for g in shapely.ops.polygonize(net) if land.contains(g.representative_point())]


def polys_edges(v): return [g.exterior for g in polys(v)]


def absorb(blocks, w):
    """Fond les îlots plus étroits que w (talus, voies doublées) dans le voisin qui les borde le plus."""
    thin = [i for i, b in enumerate(blocks) if b.buffer(-w / 2).is_empty]; keep = sorted(set(range(len(blocks))) - set(thin)); tree = STRtree([blocks[i] for i in keep]); add = {i: [blocks[i]] for i in keep}
    for i in thin:
        near = [keep[int(j)] for j in tree.query(blocks[i])]
        best = max(near, key=lambda j: blocks[i].boundary.intersection(blocks[j].boundary).length, default=None)
        if best is not None: add[best].append(blocks[i])
    return [p for v in add.values() for p in polys(unary_union(v))]
