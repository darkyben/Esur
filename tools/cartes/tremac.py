"""Tremac : les lieux-dits autour de Trémac (Guipry-Messac), découpés le long des chemins, ruisseaux et voies.

Données : OpenStreetMap (ODbL), lues dans les fichiers publics d'Overture Maps. pip install pyarrow
python3 tools/cartes/tremac.py [apercu.svg]
"""
import sys
from geo import *
from shapely import affinity

BOX = (-1.955, 47.785, -1.78, 47.9)
N_REG = 160
# Zones : nom, puis lieux-dits
Z = """
Trémac: Trémac|La Chevaleraie|La Cassière|La Grande Rivière|La Timouriaie
La Sablonnière: La Violaie|La Chênerie|La Sablonnière|La Mauvesinaie|La Cour Neuve
Ruisseau de Tréfineu: Troumel|Le Moulin de Trefineu|La Bocquenaie|La Guittais|Clos des Petits Ormeaux
Les Querys: Les Querys|La Normaie|La Lemonnaie|La Briantais|La Boscheraie
Terres de Godier: La Cloture Godier|Le Clos Rélis|Les Places|La Brousse|La Touche Morice
Le Grand Chemin: La Préjotière|Le Grand Chemin|Plassac|La Provotière
La Fosse Rouge: Les Ourmes|Le Bas Chemin|Trévin|Pélouaille|La Fosse Rouge
Courteville: La Rousselaie|Les Loyers Moison|Courteville|La Favelais|Le Bois Gory
Les Bouëxic: Le Grand Bouexic|La Bouexière Moquerel|Sainte-Marie|Le Hil|Les Landes de la Fauvelaie|La Fauvelaie
Le Plessis Anger: Le Plessis Anger|Pimbrée|Courbouton|Le Plessis
Pays de Lohéac: Le Haut Quénillac|Les Vieux Champs|Lohéac|La Rivière Petit-Pied|Chantereine
Rohan: Les Gages|La Hocquinaie|Rohan|La Michelaie
Bourg de Guipry: Le Puits Bérouard|Guipry|Ponca|La Boutinerie|Laval|L'Écusson|La Motte
Moulin Alain: Thébardais du Moulin Alain|La Bintinais|Le Moulin Alain|Le Plessis Fabron
Bord de Vilaine: La Clôture Colas|La Roche des Bouillons|La Pie Garre|Brain|Château Blanc|Le Liriot
La Ville Aulnette: Le Boulay|La Ville Aulnette|La Mouraudais|La Hardonnière|Le Melouer
La Bretonnière: La Bretonnière|Le Plessis Cottiaux|La Rimbaudière|Renino
Lande des Econnais: Lande des Econnais|La Rue Guillaume|Les Bignons|Gratte Motte
Moulin des Frotz: Le Badolier|Lourme|Le Moulin des Frotz|La Jaunette
Étang de Chaumeray: Le Perdrion|La Nichonnais|Chaumeray|Le Bois-Nantais|La Haute Bouexière|Le Talva
La Richardière: Le Petit Bouëxic|La Perdrilais|La Richardière|Le Tertre|La Tennedais
La Martinaie: La Martinaie|Baron|La Basse Cour|Le Bois au Voyer
Pays de Gravot: Gravot|La Chopinaie|La Guignardaie|La Mordantaie|Villermy
La Planchette: La Planchette|Le Poteau|La Halatais|Les Fresnes|Le Plessis de Haut
Les Avanries: La Gromilaie|La Chênaie du Sain|Les Avanries|Saint-Laurent|Ville Verte|Le Deron Hamel
La Glonnais: La Cadouère|La Glonnais|La Hauldrais|Le Placis
Les Jouzais: Bourienne|Les Jouzais|La Costardais|Sainte Anne|Le Fresche|Troumé
La Bûchère: La Bûchère|La Robinais|La Pironnaie|Friloux|Melac
Les Landes: Les Landes|La Boscherie|La Croix Renaudin|La Besnerais|La Beaufatais
Tréguily: Le Breil de Tréguily|Tréguily|La Bodinais
La Vallée: La Vallée|La Besnardais|La Hantrais|La Bessonnais
Rive de Messac: La Ville Orée|Le Breil Hardy|La Monnerie|Le Domaine|La Providence
Le Champ Roland: La Garenne|Le Champ Roland|La Mignonnais|La Glais|La Barbouénais Pichard
"""
Z = [(a, l.split('|')) for a, l in (r.split(': ') for r in Z.strip().split('\n'))]


def overture(theme, kind):
    """Extrait local d'une couche d'Overture, gardé dans data/."""
    import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq
    f = os.path.join(ROOT, 'data', f'tremac-{kind}.parquet')
    if not os.path.exists(f):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2'); root = 'overturemaps-us-west-2/release'
        last = max(x.path for x in s3.get_file_info(fs.FileSelector(root)) if x.type == fs.FileType.Directory)
        b = lambda k: pc.field('bbox', k)
        t = ds.dataset(f'{last}/theme={theme}/type={kind}/', filesystem=s3, format='parquet').to_table(
            columns=['geometry', 'names', 'subtype', 'class'], filter=(b('xmin') < BOX[2]) & (b('xmax') > BOX[0]) & (b('ymin') < BOX[3]) & (b('ymax') > BOX[1]))
        os.makedirs(os.path.dirname(f), exist_ok=True); pq.write_table(t, f)
    return [((r['names'] or {}).get('primary'), r['subtype'], r['class'], shapely.from_wkb(r['geometry'])) for r in pq.read_table(f).to_pylist()]


places = [p for p in overture('divisions', 'division') if p[0] and p[1] in ('locality', 'neighborhood')]
C = next(p[3] for p in places if p[0] == 'Trémac') # le hameau, au centre de la carte
S = .2 # unités par mètre
kx = 111320 * math.cos(math.radians(C.y)) * S; ky = 111320 * S
loc = lambda g: shapely.transform(g, lambda p: np.column_stack([(p[:, 0] - C.x) * kx, (C.y - p[:, 1]) * ky]))
O = Point(0, 0)

SKIP = {'Le Clos du Moulin Alain', 'Moulin Alain', 'La Haute Martinaie', 'La Boutelaie', 'Le Rocher', 'La Hattais', 'Le Bas Quénillac', 'La Presselais', 'La Riochais', 'Les Saudrais', 'Chantemelle'}
NOM = {'La Sablonniére': 'La Sablonnière'}
seeds = []
for n, g in sorted(((NOM.get(n.strip(' ,'), n.strip(' ,')), loc(g)) for n, _, _, g in places), key=lambda e: e[1].distance(O)):
    if n in SKIP or any(n == m or g.distance(h) < 270 * S for m, h in seeds): continue
    seeds.append((n, g))
R = seeds[N_REG][1].distance(O); extra = [s for s in seeds[N_REG:] if s[1].distance(O) < R + 1500 * S] # voisins hors carte : ils bornent les régions du bord
BRIDGES = [(709, 486), (405, 1000)] # pont des Deux Rives, écluse de Mâlon
area = O.buffer(R + 1400 * S)
water = overture('base', 'water')
vilaine = unary_union([loc(g) for n, s, c, g in water if c in ('river', 'canal') and g.geom_type.endswith('Polygon')] + [loc(g).buffer(30 * S) for n, s, c, g in water if n == 'La Vilaine' and 'Line' in g.geom_type]).buffer(1).buffer(-1)
lines = [loc(g) for n, s, c, g in water if c in ('stream', 'river') and 'Line' in g.geom_type]
lines += [loc(g) for n, s, c, g in overture('transportation', 'segment') if s in ('road', 'rail') and c not in ('service', 'footway', 'steps', 'cycleway')]
net = shapely.union_all(shapely.set_precision(np.array(lines + [area.boundary] + [p.boundary for p in polys(vilaine)], dtype=object), 1e-3))
blocks = [b for b in shapely.ops.polygonize(net) if area.contains(b.representative_point()) and not vilaine.contains(b.representative_point())]


def absorb(blocks, w):
    """Fond les îlots plus étroits que w (talus, voies doublées) dans le voisin qui les borde le plus."""
    thin = [i for i, b in enumerate(blocks) if b.buffer(-w / 2).is_empty]; keep = sorted(set(range(len(blocks))) - set(thin)); tree = STRtree([blocks[i] for i in keep]); add = {i: [blocks[i]] for i in keep}
    for i in thin:
        near = [keep[int(j)] for j in tree.query(blocks[i])]
        best = max(near, key=lambda j: blocks[i].boundary.intersection(blocks[j].boundary).length, default=None)
        if best is not None: add[best].append(blocks[i])
    return [p for v in add.values() for p in polys(unary_union(v))]


if __name__ == '__main__':
    print('Vilaine', round(vilaine.area), 'îlots', len(blocks), 'rayon', round(R / S), 'm')
    allp = seeds[:N_REG] + extra; mean = math.pi * R * R / N_REG
    cells = subdivide(absorb(blocks, 45 * S), mean / 14); nb = neighbours(cells); print(len(cells), 'cellules')
    tree = STRtree(cells); idx = []
    for n, g in allp: idx.append(next(int(i) for i in sorted(range(len(cells)), key=lambda i: cells[i].distance(g)) if i not in idx))
    own = grow(cells, nb, idx, rounds=80)
    shapes = [unary_union([c for c, o in zip(cells, own) if o == k]).intersection(O.buffer(R + 380 * S)) for k in range(N_REG)]
    shapes = [max(polys(g), key=lambda p: p.area) for g in shapes] # pas de morceau isolé sur l'autre rive
    # Fentes fines du bord : rendues à la région qui les borde le plus
    land = unary_union(shapes)
    for gap in polys(land.buffer(8).buffer(-8).difference(land).difference(vilaine.buffer(1))):
        k = max(range(N_REG), key=lambda k: shapes[k].buffer(.01).intersection(gap.boundary).length); shapes[k] = unary_union([shapes[k], gap])
    names = [n for n, _ in seeds[:N_REG]]
    sea = []
    for q in BRIDGES:
        a = min(range(N_REG), key=lambda i: shapes[i].distance(Point(q)))
        sea.append((slug(names[a]), slug(names[min((i for i in range(N_REG) if shapes[i].distance(shapes[a]) > 3), key=lambda i: shapes[i].distance(Point(q)))])))
    out = build('tremac', [(slug(n), n, slug(next(a for a, l in Z if n in l))) for n in names], [(slug(a), a, len(l) - 1, None) for a, l in Z], shapes, sea=sea, tol=3.5, keep=250, touch=6)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
