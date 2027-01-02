"""Kelt's Trunk : une carte pour rire, en forme de slip. L'élastique en haut, l'ourlet des jambes en bas, deux boules à gros bonus au milieu.

Le côté gauche est dessiné, puis retourné pour faire le droit. Carte imaginaire, sans aucune donnée extérieure.

python3 tools/cartes/kelt.py [dossier des aperçus svg]
"""
import sys
from geo import *
from quatre import ripple, split

BALL = 7 # bonus d'une boule de six régions ; les autres zones valent leur taille moins un


def curve(a, b, c, d, n=40): # courbe de Bézier
    return [tuple(sum(k * p[i] for k, p in zip(((1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3), (a, b, c, d))) for i in (0, 1)) for t in np.linspace(0, 1, n + 1)]


flip = lambda g: shapely.transform(g, lambda p: p * [-1, 1])
rect = lambda x0, y0, x1, y1: Polygon([(x0, y0), (x1, y0), (x1, y1), (x0, y1)])
sag = lambda x: 26 * (1 - (x / 700) ** 2) # l'élastique pend un peu au milieu


def kelt():
    leg = curve((-712, 400), (-450, 440), (-375, 640), (-318, 935))
    half = Polygon([(x, sag(x)) for x in np.linspace(0, -690, 30)] + leg + [(0, 950)])
    under = lambda d: Polygon([(x, sag(x) + d) for x in np.linspace(-800, 800, 60)] + [(800, 2000), (-800, 2000)])
    band = half.difference(under(125)); body = half.intersection(under(125))
    hem = body.intersection(LineString(leg).buffer(62)); body = body.difference(hem)
    ball = Point(-134, 742).buffer(116, 32)
    front = body.intersection(Polygon([(0, 0), (-215, 0)] + curve((-215, 140), (-235, 330), (-290, 480), (-420, 610), 20) + [(-420, 1000), (0, 1000)]))
    hip = body.difference(front); fly = front.intersection(rect(-52, 0, 0, 590))
    top = front.intersection(rect(-900, 0, -52, 590)); low = front.intersection(rect(-900, 590, 0, 1000)).difference(ball)

    def cells(g, pts): # partage d'un panneau entre plusieurs zones
        V = shapely.voronoi_polygons(shapely.MultiPoint(pts), extend_to=g.buffer(300)).geoms
        return [max(polys(next(v for v in V if v.contains(Point(p))).intersection(g)), key=lambda q: q.area) for p in pts]
    both = lambda g: max(polys(unary_union([g.buffer(.01), flip(g).buffer(.01)])), key=lambda q: q.area)
    star = lambda: [ball.intersection(Point(-134, 742).buffer(50, 32))] + [ball.difference(Point(-134, 742).buffer(50, 32)).intersection(Polygon([(-134, 742)] + [(-134 + 400 * math.cos(math.radians(a)), 742 + 400 * math.sin(math.radians(a))) for a in (72 * k - 90, 72 * k - 54, 72 * k - 18)])) for k in range(5)]
    hips = cells(hip, [(-600, 215), (-380, 215), (-570, 340), (-370, 390)])
    pair = [ # un côté, puis l'autre : (morceaux, nom à gauche, nom à droite)
        (split(band.intersection(rect(-900, -50, -420, 400)), 4, 1), 'L’Élastique Gauche', 'L’Élastique Droit'),
        (split(band.intersection(rect(-420, -50, -140, 400)), 4, 2), 'La Ceinture Gauche', 'La Ceinture Droite'),
        (split(hips[0], 5, 3), 'La Hanche Gauche', 'La Hanche Droite'),
        (split(hips[1], 5, 4), 'Les Plis du Matin', 'Les Plis du Soir'),
        (split(hips[2], 5, 5), 'La Fesse Gauche', 'La Fesse Droite'),
        (split(hips[3], 5, 6), 'La Couture Gauche', 'La Couture Droite'),
        (split(hem, 6, 7), 'L’Ourlet Gauche', 'L’Ourlet Droit'),
        (split(top.intersection(rect(-900, 0, 0, 365)), 5, 8), 'La Poche du Kangourou', 'La Poche du Wallaby'),
        (split(top.intersection(rect(-900, 365, 0, 2000)), 5, 9), 'Le Coton Peigné', 'Le Coton Bio'),
        (star(), 'La Boule de Pétanque', 'La Boule de Billard'),
        (split(low.intersection(rect(-900, 0, -134, 2000)), 3, 10), 'L’Aine Gauche', 'L’Aine Droite')]
    raw = [(h, zn) for p, a, b in pair for zn, f in ((a, lambda g: g), (b, flip)) for h in map(f, p)]
    raw += [(g, 'L’Étiquette') for g in split(both(band.intersection(rect(-140, -50, 0, 400))), 4, 11)]
    raw += [(both(fly).intersection(rect(-60, a, 60, b)), 'La Braguette') for a, b in zip((0, 242, 330, 417, 503), (242, 330, 417, 503, 590))]
    raw += [(g, 'L’Entre-Deux') for g in split(both(low.intersection(rect(-134, 0, 0, 2000))), 4, 12)]

    # Couverture commune : toutes les lignes sont découpées ensemble, puis chaque morceau rejoint sa région.
    net = shapely.union_all(np.array([g.boundary for g, _ in raw], dtype=object), grid_size=.5)
    tree = STRtree([g for g, _ in raw]); own = defaultdict(list)
    for f in shapely.ops.polygonize(net):
        i = tree.query(f.representative_point(), predicate='within')
        if len(i): own[int(i[0])].append(f)
        elif f.area < 40: own[int(tree.nearest(f))].append(f)
    flat = [max(polys(unary_union(own[i])), key=lambda q: q.area) for i in range(len(raw))]
    f = ripple(5, 7); shapes = [g if g.is_valid else max(polys(shapely.make_valid(g)), key=lambda q: q.area) for g in (shapely.transform(shapely.segmentize(g, 14), f) for g in flat)]

    heads = ['Le Pli', 'La Maille', 'Le Bouton', 'La Reprise', 'Le Fil', 'L’Accroc', 'Le Point', 'La Doublure', 'Le Nœud', 'La Pince', 'Le Ruban', 'La Bouloche', 'Le Lavage']
    tails = ['de Mamie', 'du Dimanche', 'du Tailleur', 'à Quarante Degrés', 'du Druide', 'de la Lessive', 'du Korrigan', 'Rebelle', 'du Grand Écart', 'du Barde', 'de Secours', 'du Séchoir', 'Porte-Bonheur', 'du Sanglier', 'des Grands Soirs', 'du Menhir', 'de l’Aventure']
    own_names = {'La Boule de Pétanque': ['Le Cochonnet', 'Le Carreau', 'Le Pointeur', 'Le Tireur', 'Le Boulodrome', 'La Fanny'], 'La Boule de Billard': ['La Noire', 'La Blanche', 'Le Tapis Vert', 'La Craie Bleue', 'La Queue de Billard', 'La Bande']}
    own_names['La Boule de Billard'][4] = 'Le Rétro'
    terr, seen = [], defaultdict(int)
    for i, (_, zn) in enumerate(raw):
        nm = own_names[zn][seen[zn]] if zn in own_names else f'{heads[i % len(heads)]} {tails[(i * 3 + i // 13) % len(tails)]}'
        seen[zn] += 1; terr.append((slug(nm), nm, slug(zn)))
    out = build('kelt', terr, [(slug(z), z, BALL if z in own_names else s - 1, None) for z, s in seen.items()], shapes, tol=2.2, keep=60, touch=9)
    tag = [i for i, (_, z) in enumerate(raw) if z == 'L’Étiquette']; tag = min(tag, key=lambda i: (round(flat[i].centroid.distance(Point(0, 80)) / 20), i))
    print('  étiquette :', terr[tag][0])
    with open(os.path.join(ROOT, 'src/engine/maps/kelt.ts'), 'w') as o: o.write(f"""import geo from './kelt.geo.json';
import {{ grande }} from './grande';

/** Un slip, pour rire : deux boules à gros bonus, l’élastique et ses ourlets. Carte imaginaire, écrite par tools/cartes/kelt.py. Collines : le cœur de chaque boule et l’étiquette. */
export const kelt = grande('kelt', 'Kelt’s Trunk', geo, ['le-cochonnet', 'la-noire', '{terr[tag][0]}']);
""")
    if len(sys.argv) > 1: preview(out, os.path.join(sys.argv[1], 'kelt.svg'))


if __name__ == '__main__': kelt()
