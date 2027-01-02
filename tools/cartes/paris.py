"""Paris vers 1789 : les vingt quartiers de 1702, les faubourgs et les villages alentour.

Données : OpenStreetMap (ODbL), lues dans les fichiers publics d'Overture Maps, posés dans data/paris-*.parquet.
Les régions suivent les rues d'aujourd'hui, sans les grandes percées du XIXe siècle ; le centre est agrandi, car ses quartiers sont tout petits.
python3 tools/cartes/paris.py [apercu.svg]
"""
import sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
from geo import *
from paris_lieux import Z

BOX = (2.25, 48.805, 2.43, 48.905)
C = (2.3455, 48.8580); KX = 111.32 * math.cos(math.radians(C[1])); KY = 111.2
LOUPE = 5.0 # km : plus c'est petit, plus le centre est agrandi
S = 400.0
# Percées postérieures à 1789 : elles ne servent pas de frontière
PERCEES = re.compile(r"Boulevard (Haussmann|de Sébastopol|de Strasbourg|Saint-Michel|Saint-Germain|Voltaire|de Magenta|Raspail|Malesherbes|Henri IV|Richard-Lenoir|Barbès|Périphérique.*)|Rue (de Rivoli|de Rennes|La Fayette|Étienne Marcel|Réaumur|de Turbigo|Monge|des Écoles|Gay-Lussac|Beaubourg|du Quatre-Septembre|Auber|du Louvre)|Avenue (de l'Opéra|de la République|Daumesnil|Foch|Kléber|Parmentier|des Gobelins)|Voie .*|Promenade .*", re.I)
# Ponts debout en 1789, plus le pont Louis XVI, alors en chantier
PONTS = [('Place Dauphine', 'Quai de la Mégisserie'), ('Place Dauphine', 'Les Grands-Augustins'), ('Le Palais', 'Le Grand Châtelet'), ('Le Palais', 'Saint-André-des-Arts'),
         ('L’Hôtel-Dieu', 'Saint-Jacques-de-la-Boucherie'), ('L’Hôtel-Dieu', 'Saint-Séverin'), ('Notre-Dame', 'La place Maubert'), ('Notre-Dame', 'L’Île Saint-Louis'),
         ('L’Île Saint-Louis', 'L’Ave-Maria'), ('L’Île Saint-Louis', 'Saint-Nicolas-du-Chardonnet'), ('Les Tuileries', 'Les Théatins'), ('La place Louis XV', 'Le Palais-Bourbon')]
BACS = [] # passages d'eau


def overture(theme, kind):
    f = os.path.join(ROOT, 'data', f'paris-{kind}.parquet')
    if not os.path.exists(f):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2'); root = 'overturemaps-us-west-2/release'
        last = max(x.path for x in s3.get_file_info(fs.FileSelector(root)) if x.type == fs.FileType.Directory); b = lambda k: pc.field('bbox', k)
        t = ds.dataset(f'{last}/theme={theme}/type={kind}/', filesystem=s3, format='parquet').to_table(
            columns=['geometry', 'names', 'subtype', 'class'], filter=(b('xmin') < BOX[2]) & (b('xmax') > BOX[0]) & (b('ymin') < BOX[3]) & (b('ymax') > BOX[1]))
        os.makedirs(os.path.dirname(f), exist_ok=True); pq.write_table(t, f)
    return [((r['names'] or {}).get('primary'), r['subtype'], r['class'], shapely.from_wkb(r['geometry'])) for r in pq.read_table(f).to_pylist()]


def warp(p):
    x, y = (p[:, 0] - C[0]) * KX, (C[1] - p[:, 1]) * KY; k = S / (1 + np.hypot(x, y) / LOUPE)
    return np.column_stack([x * k, y * k])


loc = lambda g: shapely.transform(g, warp)


def seeds():
    at = defaultdict(list)
    for th, k in (('transportation', 'segment'), ('divisions', 'division'), ('base', 'land_use'), ('base', 'infrastructure'), ('buildings', 'building')):
        for n, _, _, g in overture(th, k):
            if n: at[n.replace('’', "'").lower()].append(g)
    out = []
    for z, l in Z:
        for name, q in l:
            q = q.split('~')[-1]
            p = Point(*map(float, q.split(','))) if q[0] == '2' and ',' in q else unary_union(at[q.lower()]).centroid
            out.append((name, z, loc(p)))
    return out


def spread(cells, nb, seeds, rounds=24):
    """Chaque cellule va au repère le plus proche à pied ; les poids rapprochent les surfaces de leur voisinage, sans les égaliser."""
    c = np.array([[g.centroid.x, g.centroid.y] for g in cells]); A = np.array([g.area for g in cells]); w = np.ones(len(seeds)); goal = None
    for _ in range(rounds):
        dist = [math.inf] * len(cells); own = [-1] * len(cells); q = [(0.0, s, k) for k, s in enumerate(seeds)]
        while q:
            d, u, k = heapq.heappop(q)
            if own[u] >= 0: continue
            own[u] = k
            for v in nb[u]:
                nd = d + math.hypot(*(c[v] - c[u])) * w[k]
                if own[v] < 0 and nd < dist[v]: dist[v] = nd; heapq.heappush(q, (nd, v, k))
        a = np.bincount([o for o in own if o >= 0], weights=[x for x, o in zip(A, own) if o >= 0], minlength=len(seeds)) + 1
        if goal is None: goal = np.sqrt(a * a.mean())
        w = np.clip(w * (a / goal) ** .15, .6, 1.8)
    return own


def feed(cells, nb, own, idx, least, rounds=400):
    """Donne aux régions trop petites des cellules de leurs grandes voisines, sans couper personne."""
    A = [c.area for c in cells]; fixed = set(idx); pts = [c.centroid for c in cells]

    def whole(k, out):
        m = {i for i, o in enumerate(own) if o == k and i != out}; st = [idx[k]]; seen = {idx[k]}
        while st:
            for v in nb[st.pop()]:
                if v in m and v not in seen: seen.add(v); st.append(v)
        return len(seen) == len(m)
    for _ in range(rounds):
        area = [0.0] * len(idx)
        for a, o in zip(A, own): area[o] += a
        done = True
        for k in sorted(range(len(idx)), key=area.__getitem__):
            if area[k] >= least: break
            near = {v for i, o in enumerate(own) if o == k for v in nb[i] if own[v] != k and v not in fixed and area[own[v]] - A[v] > max(least, area[k] * 1.3)}
            for v in sorted(near, key=lambda v: pts[v].distance(pts[idx[k]])):
                if whole(own[v], v): area[own[v]] -= A[v]; area[k] += A[v]; own[v] = k; done = False; break
        if done: break
    return own


if __name__ == '__main__':
    sd = seeds(); N = len(sd)
    area = unary_union([g.buffer(105) for *_, g in sd]).buffer(260).buffer(-260)
    water = [loc(g) for n, s, c, g in overture('base', 'water') if s == 'river' and g.geom_type.endswith('Polygon')]
    seine = max(polys(unary_union(water).buffer(1).buffer(-1)), key=lambda p: p.area)
    # îles : seules la Cité et Saint-Louis existent encore à part ; le reste du lit est de l'eau
    seine = Polygon(seine.exterior, [h for h in seine.interiors if Polygon(h).area > 3000]); print('îles', [round(Polygon(h).area) for h in seine.interiors])
    lines = [loc(g) for n, s, c, g in overture('transportation', 'segment') if s == 'road' and c not in ('service', 'footway', 'steps', 'cycleway', 'path', 'motorway', 'trunk') and not (n and PERCEES.fullmatch(n))]
    lines = [g for g in lines if g.intersects(area)]
    net = shapely.union_all(shapely.set_precision(np.array(lines + [area.boundary, seine.boundary], dtype=object), 1e-3))
    shapely.prepare(area); shapely.prepare(seine)
    blocks = [b for b in shapely.ops.polygonize(net) if area.contains(b.representative_point()) and not seine.contains(b.representative_point())]
    cells = subdivide(absorb(blocks, 17), area.area / N / 16); nb = neighbours(cells); print(len(blocks), 'îlots', len(cells), 'cellules')
    idx = []
    for *_, g in sd: idx.append(next(int(i) for i in np.argsort(shapely.distance(np.array(cells, dtype=object), g)) if int(i) not in idx))
    own = spread(cells, nb, idx)
    own = feed(cells, nb, idx=idx, own=list(own), least=5600)
    shapes = [max(polys(unary_union([c for c, o in zip(cells, own) if o == k])), key=lambda p: p.area) for k in range(N)]
    land = unary_union(shapes)
    for gap in sorted(polys(area.difference(land).difference(seine.buffer(.5))), key=lambda g: -g.area): # îlots perdus : rendus à la région qui les borde le plus
        k = max(range(N), key=lambda k: shapes[k].buffer(.01).intersection(gap.boundary).length); shapes[k] = unary_union([shapes[k], gap])
    shapes = [Polygon(max(polys(g), key=lambda p: p.area).exterior) for g in shapes]
    out = build('paris', [(slug(n), n, slug(z)) for n, z, _ in sd], [(slug(z), z, len(l) - 1, None) for z, l in Z], shapes,
                sea=[(slug(a), slug(b)) for a, b in PONTS + BACS], tol=3, keep=150, touch=7)
    T = out['territories']
    for z, l in Z: # chaque zone doit tenir d'un bloc
        m = {i for i, t in enumerate(T) if t['zone'] == slug(z)}; seen = {min(m)}; st = [min(m)]
        while st: new = (set(T[st.pop()]['adj']) & m) - seen; seen |= new; st += new
        if seen != m: print('  zone coupée :', z, [T[i]['name'] for i in m - seen])
    print('  petites :', [(t['name'], t['r']) for t in sorted(T, key=lambda t: t['r'])[:8]], 'voisins', max((len(t['adj']), t['name']) for t in T))
    if len(sys.argv) > 1: preview(out, sys.argv[1])
