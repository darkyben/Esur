"""Châteaux de la Loire : communes réelles (IGN / INSEE, Licence Ouverte) regroupées autour de graines, d'Angers à Gien.

La Loire (OpenStreetMap, lue dans les fichiers publics d'Overture Maps) coupe la carte en deux : on ne la passe qu'aux ponts.
pip install shapely numpy pyarrow
python3 tools/cartes/loire.py [apercu.svg]
"""
import sys
from shapely import affinity, make_valid
from geo import *

# [id, nom de la zone, communes graines]
Z = [
    ('serrant', 'Coteaux de Serrant', "Saint-Georges-sur-Loire|Bécon-les-Granits|Lion-d'Angers"),
    ('angers', 'Portes d’Angers', 'Angers|Tiercé|Loire-Authion|Seiches-sur-le-Loir'),
    ('loir-angevin', 'Loir angevin', 'Durtal|Flèche|Lude|Vaas'),
    ('baugeois', 'Baugeois', 'Baugé-en-Anjou|Jarzé Villages|Beaufort-en-Anjou|Longué-Jumelles|Noyant-Villages'),
    ('layon', 'Coteaux du Layon', 'Chalonnes-sur-Loire|Bellevigne-en-Layon|Chemillé-en-Anjou|Lys-Haut-Layon'),
    ('aubance', 'Aubance et Thouet', 'Brissac Loire Aubance|Gennes-Val-de-Loire|Doué-en-Anjou'),
    ('saumurois', 'Saumurois', 'Saumur|Montsoreau|Montreuil-Bellay'),
    ('bourgueil', 'Vignes de Bourgueil', 'Bourgueil|Allonnes|Gizeux'),
    ('chinon', 'Pays de Rabelais', 'Chinon|Rigny-Ussé|Île-Bouchard|Avon-les-Roches'),
    ('richelieu', 'Pays de Richelieu', 'Richelieu|Sainte-Maure-de-Touraine|Champigny-sur-Veude|Nouâtre'),
    ('langeais', 'Forêts de Langeais', 'Langeais|Château-la-Vallière|Savigné-sur-Lathan|Luynes'),
    ('gatine', 'Gâtine tourangelle', 'Neuillé-Pont-Pierre|Saint-Paterne-Racan|Semblançay|Beaumont-Louestault'),
    ('indre', 'Jardins de l’Indre', 'Azay-le-Rideau|Villandry|Montbazon|Sorigny'),
    ('tours', 'Pays de Tours', 'Tours|Montlouis-sur-Loire|Cormery|Athée-sur-Cher'),
    ('vouvray', 'Coteaux de Vouvray', 'Vouvray|Château-Renault|Monnaie|Nazelles-Négron'),
    ('amboise', 'Pays d’Amboise', 'Amboise|Chenonceaux|Souvigny-de-Touraine'),
    ('loches', 'Pays de Loches', 'Loches|Reignac-sur-Indre|Manthelan|Verneuil-sur-Indre'),
    ('montresor', 'Vallée de l’Indrois', 'Montrésor|Genillé|Nouans-les-Fontaines|Écueillé|Châtillon-sur-Indre'),
    ('ligueil', 'Touraine du Sud', 'Ligueil|Descartes|Grand-Pressigny|Preuilly-sur-Claise'),
    ('blois', 'Pays de Blois', 'Blois|Veuzain-sur-Loire|Herbault|Landes-le-Gaulois|Suèvres'),
    ('chaumont', 'Entre Loire et Cher', 'Chaumont-sur-Loire|Montrichard Val de Cher|Pontlevoy'),
    ('chambord', 'Parcs royaux', 'Chambord|Cheverny|Vineuil|Saint-Laurent-Nouan'),
    ('cher', 'Vallée du Cher', 'Saint-Aignan|Selles-sur-Cher|Contres'),
    ('valencay', 'Pays de Valençay', 'Valençay|Luçay-le-Mâle|Chabris|Vicq-sur-Nahon'),
    ('romorantin', 'Sologne des étangs', 'Romorantin-Lanthenay|Neung-sur-Beuvron|Mur-de-Sologne|Salbris|Châtres-sur-Cher'),
    ('sologne', 'Grande Sologne', 'Ferté-Saint-Aubin|Lamotte-Beuvron|Chaumont-sur-Tharonne|Ligny-le-Ribault|Souvigny-en-Sologne'),
    ('vendome', 'Vendômois', 'Vendôme|Selommes|Saint-Amand-Longpré|Morée|Épuisay'),
    ('ronsard', 'Loir de Ronsard', 'Montoire-sur-le-Loir|Savigny-sur-Braye|Chartre-sur-le-Loir|Montval-sur-Loir'),
    ('dunois', 'Dunois', 'Châteaudun|Cloyes-les-Trois-Rivières|Villemaury'),
    ('petite-beauce', 'Petite Beauce', 'Talcy|Mer|Oucques La Nouvelle|Beauce la Romaine'),
    ('mauves', 'Val des Mauves', 'Beaugency|Meung-sur-Loire|Épieds-en-Beauce|Patay'),
    ('orleans', 'Orléanais', 'Orléans|Artenay|Chécy|Gidy'),
    ('val-sud', 'Val d’Orléans', 'Olivet|Cléry-Saint-André|Jargeau|Marcilly-en-Villette'),
    ('foret', 'Forêt d’Orléans', 'Neuville-aux-Bois|Loury|Vitry-aux-Loges|Chambon-la-Forêt|Bellegarde'),
    ('val-dor', 'Val d’Or', 'Châteauneuf-sur-Loire|Saint-Benoît-sur-Loire|Lorris|Ouzouer-sur-Loire'),
    ('sully', 'Pays de Sully', 'Sully-sur-Loire|Cerdon|Tigy|Poilly-lez-Gien|Isdes'),
    ('giennois', 'Giennois', 'Gien|Briare|Nogent-sur-Vernisson|Châtillon-Coligny'),
]
# Nom affiché quand celui de la commune est privé de son article, trop long, ou moins connu que le lieu
NOM = {'Flèche': 'La Flèche', 'Lude': 'Le Lude', "Lion-d'Angers": "Le Lion-d'Angers", 'Île-Bouchard': "L'Île-Bouchard", 'Chartre-sur-le-Loir': 'La Chartre-sur-le-Loir',
       'Grand-Pressigny': 'Le Grand-Pressigny', 'Ferté-Saint-Aubin': 'La Ferté-Saint-Aubin',
       'Brissac Loire Aubance': 'Brissac', 'Gennes-Val-de-Loire': 'Gennes', 'Doué-en-Anjou': 'Doué', 'Baugé-en-Anjou': 'Baugé', 'Jarzé Villages': 'Jarzé', 'Noyant-Villages': 'Noyant',
       'Beaufort-en-Anjou': 'Beaufort', 'Longué-Jumelles': 'Longué', 'Chemillé-en-Anjou': 'Chemillé', 'Bellevigne-en-Layon': 'Thouarcé', 'Lys-Haut-Layon': 'Vihiers', 'Loire-Authion': 'Authion',
       'Rigny-Ussé': 'Ussé', 'Beaumont-Louestault': 'Beaumont-la-Ronce', 'Chenonceaux': 'Chenonceau', 'Montrichard Val de Cher': 'Montrichard',
       'Veuzain-sur-Loire': 'Onzain', 'Oucques La Nouvelle': 'Oucques', 'Beauce la Romaine': 'Ouzouer-le-Marché', 'Cloyes-les-Trois-Rivières': 'Cloyes', 'Montval-sur-Loir': 'Château-du-Loir',
       'Romorantin-Lanthenay': 'Romorantin', 'Villemaury': 'Lutz-en-Dunois'}
# Ponts : rive droite, rive gauche
SEA = [('Saint-Georges-sur-Loire', 'Chalonnes-sur-Loire'), ('Angers', 'Brissac Loire Aubance'), ('Beaufort-en-Anjou', 'Gennes-Val-de-Loire'), ('Allonnes', 'Saumur'), ('Langeais', 'Rigny-Ussé'),
       ('Vouvray', 'Tours'), ('Nazelles-Négron', 'Amboise'), ('Veuzain-sur-Loire', 'Chaumont-sur-Loire'), ('Blois', 'Vineuil'), ('Mer', 'Saint-Laurent-Nouan'), ('Meung-sur-Loire', 'Cléry-Saint-André'),
       ('Orléans', 'Olivet'), ('Châteauneuf-sur-Loire', 'Jargeau'), ('Saint-Benoît-sur-Loire', 'Sully-sur-Loire'), ('Gien', 'Poilly-lez-Gien')]


def loire():
    """Tracé de la Loire, gardé dans data/."""
    import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc, pyarrow.parquet as pq
    f = os.path.join(ROOT, 'data', 'loire.parquet')
    if not os.path.exists(f):
        s3 = fs.S3FileSystem(anonymous=True, region='us-west-2'); root = 'overturemaps-us-west-2/release'
        last = max(x.path for x in s3.get_file_info(fs.FileSelector(root)) if x.type == fs.FileType.Directory); b = lambda k: pc.field('bbox', k)
        t = ds.dataset(f'{last}/theme=base/type=water/', filesystem=s3, format='parquet').to_table(columns=['geometry', 'class'],
            filter=(b('xmin') < 3) & (b('xmax') > -1.3) & (b('ymin') < 48.3) & (b('ymax') > 46.7) & (pc.field('names', 'primary') == 'La Loire'))
        os.makedirs(os.path.dirname(f), exist_ok=True); pq.write_table(t, f)
    return [shapely.from_wkb(r['geometry']) for r in pq.read_table(f).to_pylist() if r['class'] in ('river', 'stream')]


S = 800 # unités par degré : environ 2000 de large
kx = math.cos(math.radians(47.5)) * S
loc = lambda g: affinity.affine_transform(g, [kx, 0, 0, -S, 1.1 * kx, 48.3 * S])
F = []
for r in ('centre-val-de-loire', 'pays-de-la-loire'):
    F += json.load(open(fetch(f'communes-{r}.geojson', f'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions/{r}/communes-{r}.geojson')))['features']
seeds = [(c, z) for z, _, l in Z for c in l.split('|')]
if __name__ == '__main__':
    name = [f['properties']['nom'] for f in F]; com = [multi(polys(make_valid(loc(shape(f['geometry']))))) for f in F]
    miss = [c for c, _ in seeds if c not in name]; assert not miss, miss
    code = {'Allonnes': '49', 'Vineuil': '41', 'Saint-Aignan': '41', 'Contres': '41', 'Olivet': '45'} # homonymes : le bon département
    assert {c for c, _ in seeds if name.count(c) > 1} == set(code)
    at = {n: i for i, n in enumerate(name) if F[i]['properties']['code'].startswith(code.get(n, ''))}
    P = [com[at[c]].centroid for c, _ in seeds]
    land = unary_union([p.buffer(75) for p in P]).buffer(60).buffer(-75) # contour : à peu près une région autour des graines
    river = unary_union([loc(g).buffer(7.5 if 'Line' in g.geom_type else 1.5) for g in loire()]).buffer(4).buffer(-4)
    river = unary_union([Polygon(p.exterior) for p in polys(river)]) # îles fondues dans le fleuve
    cells, owner = [], []
    for i, c in enumerate(com):
        if not land.contains(c.centroid): continue
        for p in polys(c.difference(river)): cells.append(p); owner.append(i)
    centre = {'Orléans': loc(Point(1.909, 47.903))} # la plus grande part de la commune est au sud du fleuve
    idx = [max((k for k, o in enumerate(owner) if o == at[c]), key=lambda k: -cells[k].distance(centre[c]) if c in centre else cells[k].area) for c, _ in seeds]
    # Communes nouvelles, trop vastes : coupées, puis la graine prend le morceau du centre
    mid = [cells[k].representative_point() for k in idx]
    cells = subdivide(cells, 700); nb = neighbours(cells)
    idx = [next(k for k, c in enumerate(cells) if c.distance(p) < 1e-6) for p in mid]; assert len(set(idx)) == len(idx)
    own = grow(cells, nb, idx)
    shapes = [unary_union([c for c, o in zip(cells, own) if o == k]) for k in range(len(seeds))]
    shapes = [max(polys(g), key=lambda p: p.area) for g in shapes]
    lab = lambda c: NOM.get(c, c)
    for a, b in SEA: print(a, b, round(shapes[[s[0] for s in seeds].index(a)].distance(shapes[[s[0] for s in seeds].index(b)]), 1))
    out = build('loire', [(slug(lab(c)), lab(c), z) for c, z in seeds], [(z, n, len(l.split('|')) - 1, None) for z, n, l in Z], shapes,
                sea=[(slug(lab(a)), slug(lab(b))) for a, b in SEA], tol=3.5, keep=120, touch=7)
    # Le pont de chaque liaison : là où le fleuve se passe au plus court entre les deux bourgs.
    T = out['territories']; G = [shapely.from_wkt('MULTIPOLYGON(' + ','.join('((' + ','.join(q.split('L') + [q.split('L')[0]]) + '))' for q in t['d'].replace('Z', '').split('M')[1:]) + ')') for t in T]; out['bridges'] = []
    for a, b in out['seaLinks']:
        A, B = Point(T[a]['x'], T[a]['y']), Point(T[b]['x'], T[b]['y']); w = G[a].distance(G[b]); best = None
        for L in (q.exterior for q in polys(G[a])):
            for s in range(0, int(L.length), 3):
                x = L.interpolate(s); y = shapely.ops.nearest_points(x, G[b])[1]
                if x.distance(y) < w + 4 and (best is None or x.distance(A) + y.distance(B) < best[0]): best = (x.distance(A) + y.distance(B), x, y)
        _, x, y = best; k = 5 / x.distance(y); dx, dy = (y.x - x.x) * k, (y.y - x.y) * k
        out['bridges'].append([round(v, 1) for v in (x.x - dx, x.y - dy, y.x + dx, y.y + dy)])
    json.dump(out, open(os.path.join(ROOT, 'src/engine/maps/loire.geo.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
    from collections import Counter
    T = out['territories']
    for z, n, _ in Z: # chaque zone d'un seul tenant
        m = [i for i, t in enumerate(T) if t['zone'] == z]; seen = {m[0]}; st = [m[0]]
        while st:
            for v in T[st.pop()]['adj']:
                if v in m and v not in seen: seen.add(v); st.append(v)
        if len(seen) < len(m): print('zone coupée :', n, [T[i]['name'] for i in m if i not in seen])
    print('voisins', sorted(Counter(len(t['adj']) for t in T).items()), 'petites', [(t['name'], t['r']) for t in T if t['r'] < 18])
    if len(sys.argv) > 1: preview(out, sys.argv[1])
