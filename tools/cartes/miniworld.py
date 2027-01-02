"""Mini World : les régions, zones, bonus et liaisons du relevé miniworld.txt, dessinés à partir des provinces réelles.

Contours : Natural Earth 1:10m, États et provinces (domaine public).
python3 tools/cartes/miniworld.py [apercu.svg]
"""
import sys
from geo import *
from shapely import affinity
from shapely.geometry import box

URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson'
P = lambda *c: Polygon(list(zip(c[::2], c[1::2])))
CUT = { # découpes en longitude et latitude, quand une province est partagée ou déborde
    'eu': box(-11, 35.9, 40, 72), 'jp': box(128.5, 30.5, 150, 46), 'tw': box(119.9, 21, 123, 26), 'af': box(10, -36, 40, -20), 'ar': box(41, 12, 60, 20), 'br': box(-60, -35, -34.2, 0),
    'co': box(-80.95, -6, -60, 13), 'guy': box(-55, 1, -51, 7), 'shn': box(-7, -17, -5, -15), 'haw': box(-161, 18, -154, 23), 'tah': box(-150.2, -18.2, -148.8, -17.2),
    'nord': box(-76, -35.9, -60, -10), 'n53': box(-112, 53.2, -85, 61), 's53': box(-112, 48, -85, 53.2),
    'sem': box(-45.5, 62.6, -10, 70), 'kuj': box(-60, 58, -30, 62.6), 'qeq': box(-60, 62.6, -45.5, 69.25), 'tun': box(-38, 70, -5, 84.5),
    'int': P(-52, 69.25, -45.5, 69.25, -45.5, 70, -38, 70, -38, 84.5, -52, 84.5), 'qaa': box(-80, 69.25, -52, 84.5),
    'kiv': P(-111, 59, -79, 59, -79, 63, -84, 65.5, -87, 66.2, -111, 63.2), 'arc2': P(-130, 63.2, -111, 63.2, -87, 66.2, -89, 70, -89, 76, -89, 84, -130, 84), 'baf': P(-79, 50, -79, 63, -84, 65.5, -87, 66.2, -89, 70, -89, 84, -50, 84, -50, 50),
    'qs': P(-81, 44, -81, 51.6, -76, 50.2, -68.5, 50.2, -68.5, 44), 'gas': P(-68.5, 44, -68.5, 50.2, -66, 50.2, -66, 49.6, -61, 49.2, -61, 44), 'qn': P(-81, 51.6, -76, 50.2, -66, 50.2, -66, 49.6, -61, 49.2, -56, 49.2, -56, 64, -81, 64),
    'ala1': box(-169, 67.3, -140, 72), 'ala2': box(-169, 50, -154.5, 67.3), 'ala3': box(-154.5, 63.2, -140, 67.3), 'ala4': box(-154.5, 50, -129, 63.2),
    'wak': box(71.6, 36.3, 75, 38.6), 'afg': P(60, 29, 72, 29, 72, 36.3, 71.6, 36.3, 71.6, 39, 60, 39),
    'arc': box(30, 55, 60, 72), 'moh': P(118, 48.6, 126, 48.6, 126.2, 51, 127, 54, 118, 54), 'man': P(118, 38, 136, 38, 136, 54, 127, 54, 126.2, 51, 126, 48.6, 118, 48.6),
    'kze': P(67.9, 40, 95, 40, 95, 56, 73.5, 56, 73.5, 50, 71, 45, 70.96, 42.25), 'kzc': P(55, 40, 67.9, 40, 70.96, 42.25, 71, 45, 73.5, 50, 73.5, 56, 55, 56),
    'obn': P(60, 60, 72.5, 60, 72.5, 67.3, 90, 67.3, 90, 75, 60, 75), 'obs': P(72.5, 60, 90, 60, 90, 67.3, 72.5, 67.3),
    'tay': P(70, 82, 115, 82, 115, 60, 98, 60, 98, 65.5, 70, 65.5), 'pla': P(70, 65.5, 98, 65.5, 98, 60, 115, 60, 115, 50, 70, 50),
    'tun2': P(96, 49, 103.5, 49, 103.5, 53.5, 96, 53.5), 'bur': P(103.5, 49, 120, 49, 120, 58, 103.5, 58),
    'chw': P(105, 48, 114.5, 48, 117, 54.5, 120.2, 56.3, 120.2, 59, 105, 59), 'che': P(114.5, 48, 123, 48, 123, 59, 120.2, 59, 120.2, 56.3, 117, 54.5),
    'sak1': P(100, 54, 120.2, 54, 120.2, 60.5, 124, 62.5, 124, 78, 100, 78), 'sak2': P(120.2, 54, 133, 54, 133, 60.5, 128, 62.5, 124, 62.5, 120.2, 60.5),
    'sak3': P(133, 54, 139, 54, 139, 78, 124, 78, 124, 62.5, 128, 62.5, 133, 60.5), 'sak4': box(139, 54, 165, 78),
}
WEST = -169.2 # le bord de la carte passe par le détroit de Béring
KEEP_E = {'RUS', 'NZL'}


def gall(x, y): return np.stack([np.radians(x) * .7071, -1.7071 * np.tan(np.radians(y) / 2)], -1)


def read():
    N, Z, E = [], [], []
    for l in open(os.path.join(os.path.dirname(__file__), 'miniworld.txt')):
        l = l.strip()
        if not l or l[0] == '#': continue
        if '|' not in l: z, v = l.rsplit('=', 1); Z.append((z, int(v))); continue
        k, n, e, land = l.split('|'); N.append((int(k), n, Z[-1][0], land)); E += [(int(k), int(b)) for b in e.split()]
    return N, Z, E


if __name__ == '__main__':
    N, Z, E = read(); at = {k: i for i, (k, *_) in enumerate(N)}; F = defaultdict(list)
    for f in json.load(open(fetch('ne_10m_admin_1.geojson', URL)))['features']:
        p = f['properties']; g = shape(f['geometry']); g = g if g.is_valid else shapely.make_valid(g)
        F[p['adm0_a3']].append((p['name'] or '', g))
    F['RUS'] = [(n, unary_union([affinity.translate(q, 360) if q.centroid.x < -100 else q for q in polys(g)])) for n, g in F['RUS']]
    shapes = []
    for k, n, z, land in N:
        got = []
        for code, body in re.findall(r'(?:^| )([A-Z]{3})((?:(?! [A-Z]{3}(?:$|[ :@])).)*)', land):
            names, _, cut = body.lstrip(':').partition('@'); skip = names.startswith('-'); want = [w for w in names.lstrip('-').split(',') if w]
            have = {m for m, _ in F[code]}; assert have and not set(want) - have, (n, code, set(want) - have)
            gs = [g for m, g in F[code] if not want or (m in want) != skip]
            if cut: gs = [g.intersection(CUT[cut]) for g in gs]
            got += [g for g in gs if not g.is_empty]
        u = unary_union([multi(polys(g)) for g in got]); assert polys(u), n
        shapes.append(shapely.transform(multi(polys(u)), lambda q: gall(q[:, 0], q[:, 1]) * 1000))
    # petites îles agrandies pour rester jouables ; les archipels gardent leurs plus grandes terres
    small = {'Samoa': 2900, 'Tahiti': 2900, 'Sainte-Hélène': 2900, 'Açores': 3300, 'Singapour': 2600, 'Hawaï': 4200, 'Hainan': 3000, 'Taïwan': 3600, 'Malouines': 3600, 'Sri Lanka': 3800, 'Svalbard': 7500, 'Îles Salomon': 5200}
    shift = {'Singapour': (34, -14), 'Hainan': (4, 22), 'Taïwan': (16, 4), 'Sri Lanka': (14, 20), 'Samoa': (16, 0), 'Tahiti': (26, 0), 'Îles Salomon': (20, 0), 'Hawaï': (0, 0)}
    for i, (k, n, *_) in enumerate(N):
        g = shapes[i]
        if n in small:
            big = max(p.area for p in polys(g)); g = multi([p for p in polys(g) if p.area > big * .12])
            if n in ('Açores', 'Singapour', 'Samoa', 'Tahiti', 'Sainte-Hélène'): g = max(polys(g), key=lambda p: p.area)
            f = max(1, math.sqrt(small[n] / g.area)); shapes[i] = affinity.translate(affinity.scale(g, f, f, origin=g.centroid), *shift.get(n, (0, 0)))
    for n, d in {'Philippines': 24, 'Java': 12, 'Antilles': 12, 'Malouines': 14, 'Hawaï': 16, 'Îles Salomon': 26, 'Svalbard': 8, 'Açores': 12, 'Singapour': 10, 'Samoa': 10, 'Tahiti': 10, 'Sainte-Hélène': 10, 'Taïwan': 8}.items(): # îles d'un archipel soudées, pour que l'effectif tienne dessus
        i = next(i for i, t in enumerate(N) if t[1] == n); rest = unary_union([shapes[j] for j in range(len(N)) if j != i and shapes[j].distance(shapes[i]) < 60] or [Point(9e9, 0)])
        shapes[i] = shapes[i].buffer(d).buffer(-d * .55).difference(rest.buffer(4))
    solid = {i: shapes[i] for i, t in enumerate(N) if t[1] in small}
    ar = np.array([s.area for s in shapes]); shapes = [shapely.make_valid(s) for s in cartogram([shapely.segmentize(s, 12) for s in shapes], ar ** .45, rounds=10)]
    for i, g in solid.items(): # une île seule garde sa forme, la carte déformée ne la déplace que
        a, b = g.centroid, shapes[i].centroid; shapes[i] = affinity.translate(g, b.x - a.x, b.y - a.y)
    for i in solid: # un bras d'eau autour d'elle
        for j, s in enumerate(shapes):
            if j != i and s.distance(shapes[i]) < 9: shapes[i] = multi(polys(shapes[i].difference(s.simplify(1).buffer(9, quad_segs=2))))
    shapes = [affinity.scale(s, .62, .62, origin=(0, 0)) for s in shapes]
    ids = [slug(n) for _, n, *_ in N]; links = {i: set() for i in ids}
    for a, b in E: links[ids[at[a]]].add(ids[at[b]]); links[ids[at[b]]].add(ids[at[a]])
    out = build('miniworld', [(ids[i], n, slug(z)) for i, (_, n, z, _) in enumerate(N)], [(slug(z), z, v, None) for z, v in Z], shapes, links=links, tol=3, keep=22, river=2.4, touch=2)
    T = out['territories']; print('petites :', sorted((t['r'], t['name']) for t in T)[:14]); print('bbox', out['bbox']); print('sans contact :', ', '.join(f"{T[a]['name']}–{T[b]['name']}" for a, b in out['seaLinks']))
    nb = neighbours([shapely.make_valid(s) for s in shapes]); print('bras d\'eau :', ', '.join(f'{N[i][1]}–{N[j][1]} {L:.0f}' for i in range(len(N)) for j, L in nb[i].items() if i < j and ids[j] not in links[ids[i]]))
    if len(sys.argv) > 1: preview(out, sys.argv[1])
