"""Cartes imaginaires à quatre bases : un quart de carte est dessiné, puis tourné trois fois. Les quatre places sont donc identiques.

Les Quatre Gués : prairies coupées par quatre rivières en spirale, passées à gué, autour d'un lac et de son île.
Le Mont-Cloître : quatre bastions fermés par des falaises autour d'un sanctuaire à quatre portes.

python3 tools/cartes/quatre.py [dossier des aperçus svg]
"""
import sys
from geo import *

rot = lambda g, k: shapely.transform(g, lambda p: [p, np.column_stack([-p[:, 1], p[:, 0]]), -p, np.column_stack([p[:, 1], -p[:, 0]])][k % 4])
pol = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
arc = lambda r, a, b: LineString([pol(r, a + (b - a) * i / 40) for i in range(41)])
four = lambda g: unary_union([rot(g, k) for k in range(4)])


def ripple(seed, amp):
    """Déplacement lisse : rend les bords irréguliers sans changer aucun voisinage."""
    rnd = np.random.default_rng(seed); W = []
    for wave, a in ((420, 1), (190, .4), (100, .13)):
        for _ in range(4): t = rnd.uniform(0, 2 * math.pi); W.append((math.cos(t) * 2 * math.pi / wave, math.sin(t) * 2 * math.pi / wave, *rnd.uniform(0, 2 * math.pi, 2), a * amp / 2))

    def f(p):
        q = p.copy()
        for kx, ky, u, v, a in W: s = p[:, 0] * kx + p[:, 1] * ky; q[:, 0] += a * np.sin(s + u); q[:, 1] += a * np.sin(s + v)
        return q
    return f


def split(p, n, seed):
    """Coupe une zone en n régions de surfaces proches."""
    rnd = np.random.default_rng(seed); x0, y0, x1, y1 = p.bounds; best = None
    for _ in range(30):
        q = []
        while len(q) < n:
            a = Point(rnd.uniform(x0, x1), rnd.uniform(y0, y1))
            if p.contains(a): q.append(a)
        for _ in range(25):
            c = [g.intersection(p) for g in shapely.voronoi_polygons(shapely.MultiPoint(q), extend_to=p).geoms]; q = [g.centroid for g in c]
        if len(c) != n or any(len(polys(g)) != 1 for g in c): continue
        A = [g.area for g in c]; s = max(A) / min(A) + max(g.length ** 2 / g.area for g in c) / 12
        if best is None or s < best[0]: best = (s, c)
    return best[1]


def make(name, title, doc, land, core, zones, core_name, words, bridges, seed, amp, hill=None):
    """zones : [(centre, nombre de régions, quatre noms)], la première est la base. core : île ou sanctuaire du milieu, en cinq régions."""
    rest = land.difference(core); K = len(zones)
    P = [Point(rot(Point(c), k).coords[0]) for k in range(4) for c, *_ in zones]
    V = shapely.voronoi_polygons(shapely.MultiPoint(P), extend_to=land.buffer(300))
    cell = [next(g for g in V.geoms if g.contains(p)).intersection(rest) for p in P]
    # Un morceau coupé de sa zone par l'eau ou une falaise va à la voisine qui le borde le plus.
    main = [max(polys(g), key=lambda q: q.area) for g in cell]; lost = [q for g, m in zip(cell, main) for q in polys(g) if q is not m and q.area > 1]
    add = [[m] for m in main]
    for q in lost: add[max(range(len(main)), key=lambda i: q.buffer(.01).intersection(main[i]).area)].append(q)
    Z = [max(polys(unary_union([a.buffer(.005) for a in v])), key=lambda q: q.area) for v in add[:K]]
    parts = [split(z, n, seed + i) for i, (z, (_, n, _)) in enumerate(zip(Z, zones))]
    r = math.sqrt(core.area / math.pi); keep = Point(0, 0).buffer(r * .45, 32)
    wedge = [core.difference(keep).intersection(Polygon([(0, 0)] + [pol(r * 3, a + 90 * k) for a in (-45, 0, 45)])) for k in range(4)]
    raw = [(g, k, z) for k in range(4) for z in range(K) for g in (rot(c, k) for c in parts[z])] + [(keep, 0, -1)] + [(w, k, -1) for k, w in enumerate(wedge)]
    # Couverture commune : toutes les lignes sont découpées ensemble, puis chaque morceau rejoint sa région.
    net = unary_union(shapely.set_precision(np.array([shapely.segmentize(g, 14).boundary for g, *_ in raw], dtype=object), .02))
    tree = STRtree([g for g, *_ in raw]); own = defaultdict(list)
    for f in shapely.ops.polygonize(net):
        i = tree.query(f.representative_point(), predicate='within')
        if len(i): own[int(i[0])].append(f)
        elif f.area < 40: j = int(tree.nearest(f)); own[j].append(f)
    flat = [unary_union(own[i]) for i in range(len(raw))]; flat = [max(polys(g), key=lambda q: q.area) for g in flat]
    nb = neighbours(flat); n = len(flat); q = (n - 5) // 4
    turn = lambda i, k: (i + k * q) % (4 * q) if i < 4 * q else i if i == 4 * q else 4 * q + 1 + (i - 4 * q - 1 + k) % 4
    link = {(turn(i, k), turn(j, k)) for i in range(n) for j, L in nb[i].items() if L > 16 for k in range(4)}
    sea = set()
    for a, b in bridges: # chaque passage relie les deux régions les plus proches de ses bouts, dans les quatre quarts
        i, j = (min(range(n), key=lambda i: flat[i].distance(Point(p))) for p in (a, b)); assert i != j, (a, b)
        sea |= {(turn(i, k), turn(j, k)) for k in range(4)}
    zid, terr, used = [], [], set()
    for i, (_, k, z) in enumerate(raw):
        zn = core_name if z < 0 else zones[z][2][k]; zid.append(zn)
        t = 0
        while True: # une tête et une suite, jamais deux fois le même nom
            nm = f'{words[0][(i * 5 + t) % len(words[0])]} {words[1][(i * 11 + t * 7) % len(words[1])]}'
            if nm not in used: break
            t += 1
        used.add(nm); terr.append((slug(nm), nm, slug(zn)))
    f = ripple(seed, amp); shapes = [g if g.is_valid else max(polys(shapely.make_valid(g)), key=lambda q: q.area) for g in (shapely.transform(g, f) for g in flat)]; ids = [t[0] for t in terr]
    links = {a: {ids[j] for j in range(n) if (i, j) in link or (j, i) in link} for i, a in enumerate(ids)}
    sizes = {zn: zid.count(zn) for zn in dict.fromkeys(zid)}
    out = build(name, terr, [(slug(z), z, s - 1 + (z == core_name), None) for z, s in sizes.items()], shapes, links=links, sea=[(ids[a], ids[b]) for a, b in sea], tol=2.2, keep=60, river=5, touch=9)
    # Départs : les quatre régions de la base les plus loin du centre. Collines : le milieu, et deux lieux opposés à égale distance de deux bases.
    base = sorted(range(zones[0][1]), key=lambda i: -flat[i].centroid.distance(Point(0, 0)))[:4]
    adj = [t['adj'] for t in out['territories']]

    def far(src):
        d = {s: 0 for s in src}; st = list(src)
        for u in st:
            for v in adj[u]:
                if v not in d: d[v] = d[u] + 1; st.append(v)
        return d
    D = [far([turn(b, k) for b in base]) for k in range(4)]; mid = 4 * q; C = far([mid])
    assert all(D[k][turn(i, k)] == D[0][i] for i in range(n) for k in range(4)), 'les quatre quarts diffèrent'
    # `hill` impose la colline du premier quart, quand les parties d'essai en préfèrent une autre.
    hill = ids.index(hill) if hill else min((i for i in range(4 * q) if C[i] >= 3), key=lambda i: (abs(D[0][i] - D[1][i]) * 3 + abs(min(D[0][i], D[1][i]) - 4) + (min(D[2][i], D[3][i]) <= D[0][i]) * 9, flat[i].centroid.distance(Point(0, 0))))
    print('  collines :', [ids[i] for i in (mid, hill, turn(hill, 2))], 'distances aux bases', [[D[k][i] for k in range(4)] for i in (mid, hill, turn(hill, 2))], '; entre bases', [min(D[0][turn(b, k)] for b in base) for k in (1, 2, 3)])
    print('  départs :', [[ids[turn(b, k)] for b in base] for k in range(4)])
    js = lambda l: '[' + ', '.join(f"'{ids[i]}'" for i in l) + ']'
    homes = [js([turn(b, k) for b in base]) for k in range(4)]
    with open(os.path.join(ROOT, 'src/engine/maps', name + '.ts'), 'w') as o: o.write(f"""import geo from './{name}.geo.json';
import {{ grande }} from './grande';

/** {doc} Carte imaginaire, écrite par tools/cartes/quatre.py : quatre quarts identiques, une base chacun. */
export const {name} = grande('{name}', '{title}', geo, {js([mid, hill, turn(hill, 2)])}, [
{chr(10).join('  ' + h + ',' for h in homes)}
]);
""")
    if len(sys.argv) > 1: preview(out, os.path.join(sys.argv[1], name + '.svg'))


def gues():
    disc = Polygon([pol(1000 + 45 * math.cos(math.radians(8 * a)), a) for a in range(360)])
    bend = lambda r: 62 * (r - 255) / 745 # la rivière tourne en s'éloignant du lac
    river = LineString([pol(r, bend(r)) for r in range(225, 1120, 15)]).buffer(19)
    pond = Polygon([pol(640 + 62 * math.cos(t), 78 + 9 * math.sin(t)) for t in np.linspace(0, 6.28, 40)[:-1]])
    core = Point(0, 0).buffer(185, 32); land = disc.difference(Point(0, 0).buffer(238, 32)).difference(four(river)).difference(four(pond)).union(core)
    at = lambda r, a: pol(r, a + bend(r)) # a : angle depuis la rivière, de 0 à 90
    ford = lambda r: (at(r, -40 / r * 57.3), at(r, 40 / r * 57.3))
    Z = [(at(865, 47), 5, ['Bourg-Levant', 'Bourg-Midi', 'Bourg-Couchant', 'Bourg-la-Bise']),
         (at(890, 17), 5, ['Les Longues Haies', 'Les Foins Dorés', 'Les Grands Pacages', 'Les Prés Givrés']),
         (at(890, 75), 5, ['La Garenne aux Lièvres', 'Le Bois des Charmes', 'Le Vallon des Ruches', 'La Combe aux Loups']),
         (at(640, 14), 5, ['Les Saules Pleureurs', 'La Roselière', 'Les Joncs Noirs', 'Les Aulnes Gris']),
         (at(650, 44), 5, ['Les Moissons', 'Les Coquelicots', 'La Bruyère Rousse', 'Les Genêts']),
         (at(660, 76), 5, ['Le Pays des Meules', 'Les Vergers Clos', 'Les Terres Franches', 'Les Bergeries Hautes']),
         (at(405, 25), 4, ['Rive des Hérons', 'Rive des Cygnes', 'Rive des Loutres', 'Rive des Grues']),
         (at(420, 68), 4, ['Les Pontons', 'Les Nasses', 'Les Lavandières', 'Les Passeurs'])]
    W = (['Le Pré', 'La Lande', 'Le Clos', 'La Haie', 'Le Moulin', 'La Ferme', 'Le Verger', 'La Mare', 'Le Bosquet', 'La Grange', 'Le Champ', 'La Prairie', 'Le Talus'],
         ['aux Alouettes', 'du Vieux Chêne', 'des Trois Sœurs', 'au Blaireau', 'de la Meunière', 'des Ronces', 'du Tisserand', 'aux Grillons', 'du Berger', 'de l’Orme', 'des Chardons', 'au Renard', 'du Colporteur', 'des Mésanges', 'de la Veuve', 'aux Chevreuils', 'du Puits', 'des Abeilles', 'du Forgeron'])
    make('gues', 'Les Quatre Gués', 'Prairies coupées par quatre rivières passées à gué, autour d’une île.', land, core, Z, 'L’Île du Marché', W, [ford(390), ford(640), ford(890), (pol(170, 45), pol(262, 45))], 7, 17, 'le-clos-aux-grillons')


def cloitre():
    box = Polygon([((abs(math.cos(t)) ** .55) * math.copysign(960, math.cos(t)), (abs(math.sin(t)) ** .55) * math.copysign(960, math.sin(t))) for t in np.linspace(0, 2 * math.pi, 241)[:-1]])
    core = Point(0, 0).buffer(200, 32)
    # Falaise du bastion : un arc autour du coin, ouvert par une seule porte. Falaise du sanctuaire : un anneau ouvert sur les quatre côtés.
    corner = Point(870, 870); wall = lambda a, b: LineString([(870 + 500 * math.cos(math.radians(t)), 870 + 500 * math.sin(math.radians(t))) for t in np.linspace(a, b, 40)]).buffer(17)
    cliff = unary_union([wall(150, 212), wall(240, 305), arc(218, 17, 73).buffer(18), LineString([(560, -95), (560, 95)]).buffer(24)])
    land = box.difference(four(cliff))
    Z = [((700, 700), 5, ['Bastion de l’Aigle', 'Bastion du Cerf', 'Bastion de l’Ours', 'Bastion du Lion']),
         ((800, 235), 5, ['Les Carrières', 'Les Mines d’Argent', 'Les Forges Basses', 'Les Fours à Chaux']),
         ((800, -235), 5, ['La Pinède', 'Les Sapins Noirs', 'La Chênaie', 'Les Bouleaux']),
         ((800, 0), 5, ['La Porte du Levant', 'La Porte du Midi', 'La Porte du Couchant', 'La Porte de la Bise']),
         ((455, 215), 4, ['Les Éboulis', 'Les Marches Usées', 'La Voie des Stèles', 'Les Colonnes Brisées']),
         ((455, -215), 4, ['Les Ermitages', 'Les Jardins Clos', 'Le Champ des Croix', 'Les Cellules']),
         ((400, 0), 4, ['Le Parvis des Cierges', 'Le Parvis des Cloches', 'Le Parvis des Reliques', 'Le Parvis des Orgues']),
         ((330, 330), 5, ['Le Col des Pèlerins', 'Le Col des Corbeaux', 'Le Col des Chèvres', 'Le Col des Tempêtes'])]
    W = (['La Tour', 'Le Rocher', 'La Chapelle', 'Le Sentier', 'La Corniche', 'Le Guet', 'La Crypte', 'Le Ravin', 'L’Oratoire', 'La Grotte', 'Le Calvaire', 'La Terrasse', 'Le Mur'],
         ['du Pénitent', 'des Hiboux', 'de Saint-Aubert', 'du Sonneur', 'aux Lichens', 'de l’Abbesse', 'du Vent', 'des Copistes', 'au Faucon', 'de la Relique', 'du Vieux Moine', 'des Sentinelles', 'aux Cierges', 'du Novice', 'de la Source', 'des Gisants', 'du Prieur', 'aux Choucas', 'de l’Ermite'])
    make('cloitre', 'Le Mont-Cloître', 'Quatre bastions fermés par des falaises, autour d’un sanctuaire à quatre portes.', land, core, Z, 'Le Sanctuaire', W, [], 21, 13)


if __name__ == '__main__': gues(); cloitre()
