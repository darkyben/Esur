"""Australie (« Simon's map ») : villes, parcs et déserts réels, une région autour de chaque lieu, sans franchir les frontières d'États.

Côtes : Natural Earth 1:10m (domaine public), via world-atlas (npm). Frontières d'États et récifs : tracés ici à la main.
python3 tools/cartes/australie.py [apercu.svg]
"""
import sys
from geo import *
from shapely import affinity

# (id, nom de la zone, « État : lieu lat lon | … »). Un lieu marqué * est une île : elle garde son contour, agrandi.
Z = [
    ('kimberley', 'Kimberley', 'WA', 'Broome -18.3 122.6|Derby -16.9 123.9|Plateau Mitchell -14.9 125.8|Fitzroy Crossing -18.3 125.6|Kununurra -15.8 128.3|Bungle Bungle -17.5 128.5'),
    ('pilbara', 'Pilbara', 'WA', 'Karratha -21.0 116.6|Port Hedland -20.7 118.8|Marble Bar -21.3 120.4|Karijini -22.6 118.0|Newman -23.6 120.0'),
    ('corail', 'Côte de Corail', 'WA', 'Ningaloo -22.5 114.1|Carnarvon -24.4 114.2|Baie Shark -26.3 114.2|Mont Augustus -24.3 116.9'),
    ('mid-west', 'Mid West', 'WA', 'Kalbarri -27.9 114.6|Geraldton -29.0 115.1|Mount Magnet -28.3 117.8|Meekatharra -26.4 118.4'),
    ('perth', 'Région de Perth', 'WA', 'Perth -32.0 116.0|Les Pinnacles -30.6 115.4|Northam -31.3 117.2|Île Rottnest* -32.0 114.2'),
    ('sud-ouest', 'Sud-Ouest', 'WA', 'Margaret River -33.9 115.4|Albany -34.7 117.7|Hyden -32.5 119.0|Esperance -33.5 121.9'),
    ('goldfields', 'Champs d’or', 'WA', 'Kalgoorlie -30.7 121.4|Norseman -32.2 122.3|Laverton -28.6 122.7|Wiluna -26.6 120.9'),
    ('deserts', 'Déserts de l’Ouest', 'WA', 'Grand Désert de Sable -20.8 123.5|Désert de Gibson -24.3 125.0|Wolfe Creek -19.5 127.6|Lac Mackay -22.4 127.9|Warburton -26.2 126.9'),
    ('nullarbor', 'Plaine de Nullarbor', 'WA', 'Désert Victoria -28.9 126.7|Rawlinna -30.9 125.2|Eucla -31.5 128.2'),
    ('nullarbor', '', 'SA', 'Cook -30.5 130.5|Maralinga -28.6 131.0'),
    ('top-end', 'Top End', 'NT', 'Darwin -12.7 131.0|Kakadu -13.0 132.6|Daly River -13.9 130.6|Katherine -14.7 132.4|Îles Tiwi* -10.9 130.3'),
    ('arnhem', 'Terre d’Arnhem', 'NT', 'Maningrida -12.4 134.3|Nhulunbuy -12.7 136.3|Ngukurr -14.4 134.9|Groote Eylandt* -14.3 137.6'),
    ('barkly', 'Barkly', 'NT', 'Daly Waters -16.6 133.6|Borroloola -16.6 136.3|Tennant Creek -19.0 134.3|Karlu Karlu -20.9 134.6|Alpurrurulam -20.7 137.1'),
    ('tanami', 'Tanami', 'NT', 'Victoria River -16.2 130.1|Lajamanu -18.6 130.4|Yuendumu -21.6 131.0'),
    ('centre-rouge', 'Centre rouge', 'NT', 'Uluru -25.2 130.9|Kings Canyon -23.9 131.3|Alice Springs -23.6 133.9|Finke -25.3 134.1|Désert de Simpson -24.5 136.6'),
    ('opale', 'Pays de l’opale', 'SA', 'Coober Pedy -29.0 134.6|Pukatja -26.9 132.4|Oodnadatta -27.3 135.6|Lac Eyre -28.4 137.6|Woomera -31.0 136.3'),
    ('flinders', 'Monts Flinders', 'SA', 'Wilpena Pound -31.6 138.6|Port Augusta -32.6 138.3|Leigh Creek -30.0 139.0|Innamincka -27.8 140.1|Olary -32.3 140.2'),
    ('eyre', 'Péninsule d’Eyre', 'SA', 'Ceduna -32.1 133.6|Port Lincoln -34.4 135.8|Whyalla -33.1 136.7'),
    ('adelaide', 'Région d’Adélaïde', 'SA', 'Adélaïde -35.0 138.7|Barossa -33.9 139.0|Yorke -34.5 137.6|Renmark -34.3 140.4|Coorong -35.8 139.9|Mount Gambier -37.4 140.6|Île Kangourou* -36.4 136.9'),
    ('cap-york', 'Cap York', 'QLD', 'Bamaga -11.2 142.5|Weipa -12.8 142.1|Coen -14.0 143.1|Kowanyama -15.4 142.2|Cooktown -15.4 144.7'),
    ('tropiques', 'Tropiques humides', 'QLD', 'Daintree -16.4 145.1|Cairns -17.2 145.6|Chillagoe -17.3 144.0|Innisfail -18.1 145.8'),
    ('recif', 'Grande Barrière', 'MER', 'Récif Agincourt* -16.2 147.3|Récif du Cœur* -18.8 149.6|Île Heron* -22.3 152.9'),
    ('golfe', 'Golfe de Carpentarie', 'QLD', 'Normanton -17.8 141.2|Burketown -18.1 139.0|Mount Isa -20.6 139.2|Cloncurry -20.4 141.1|Georgetown -18.5 143.3'),
    ('whitsunday', 'Côte des Whitsunday', 'QLD', 'Townsville -19.6 146.7|Charters Towers -20.6 145.9|Airlie Beach -20.5 148.2|Mackay -21.6 148.9'),
    ('dinosaures', 'Terres des dinosaures', 'QLD', 'Hughenden -20.9 143.7|Winton -22.4 142.6|Longreach -23.5 144.3|Blackall -24.6 145.4'),
    ('channel', 'Channel Country', 'QLD', 'Boulia -22.9 139.8|Birdsville -25.3 139.4|Windorah -25.3 142.3|Thargomindah -28.0 142.6'),
    ('capricorne', 'Tropique du Capricorne', 'QLD', 'Rockhampton -23.3 150.1|Gladstone -24.3 151.0|Emerald -23.4 148.1|Clermont -22.6 147.0'),
    ('outback-sud', 'Maranoa', 'QLD', 'Charleville -26.3 146.0|Cunnamulla -28.1 145.4|Roma -26.3 148.7|Saint George -28.1 148.3'),
    ('fraser', 'Côte de Fraser', 'QLD', 'Bundaberg -25.0 152.0|Gympie -26.1 152.5|Kingaroy -26.1 151.1|K’gari* -25.0 154.3'),
    ('brisbane', 'Région de Brisbane', 'QLD', 'Brisbane -27.3 152.7|Gold Coast -28.0 153.1|Toowoomba -27.4 151.5|Goondiwindi -28.3 150.5'),
    ('outback-ngs', 'Outback de Nouvelle-Galles', 'NSW', 'Broken Hill -31.9 141.8|Tibooburra -29.8 142.1|Bourke -30.1 145.5|Cobar -31.7 145.5|Lac Mungo -33.3 142.9'),
    ('riverina', 'Riverina', 'NSW', 'Hay -34.5 144.8|Griffith -33.9 146.3|Wagga Wagga -35.2 147.2|Deniliquin -35.4 145.5'),
    ('centre-ouest', 'Plaines du Centre-Ouest', 'NSW', 'Dubbo -32.0 148.4|Parkes -33.1 148.1|Bathurst -33.5 149.5|Lightning Ridge -29.6 147.9|Moree -29.6 149.9'),
    ('nord-est', 'Côte du Nord', 'NSW', 'Byron Bay -28.8 153.1|Coffs Harbour -30.0 152.7|Port Macquarie -31.4 152.3|Armidale -30.1 151.4|Tamworth -31.2 150.6'),
    ('sydney', 'Région de Sydney', 'NSW', 'Sydney -33.8 151.0|Montagnes Bleues -33.5 150.3|Newcastle -32.5 151.5|Wollongong -34.7 150.5'),
    ('alpes', 'Alpes australiennes', 'NSW', 'Canberra -35.3 149.0|Batemans Bay -35.8 149.9|Mont Kosciuszko -36.3 148.5|Eden -36.9 149.7'),
    ('murray', 'Mallee et Murray', 'VIC', 'Mildura -34.6 141.8|Swan Hill -35.5 142.9|Horsham -36.3 141.6|Bendigo -36.5 144.1'),
    ('grand-ocean', 'Route du Grand Océan', 'VIC', 'Grampians -37.3 142.3|Warrnambool -38.1 141.6|Douze Apôtres -38.5 143.2'),
    ('melbourne', 'Région de Melbourne', 'VIC', 'Melbourne -37.6 145.1|Geelong -38.1 144.1|Ballarat -37.3 143.6|Île Phillip* -39.4 144.6'),
    ('gippsland', 'Gippsland et pays de Kelly', 'VIC', 'Glenrowan -36.4 146.1|Shepparton -36.5 145.2|Mount Buffalo -36.7 147.1|Wilsons Promontory -38.5 146.3|Lakes Entrance -37.6 148.0'),
    ('tasmanie', 'Tasmanie', 'TAS', 'Cradle Mountain -41.5 145.7|Launceston -41.3 147.1|Freycinet -41.9 148.0|Strahan -42.4 145.7|Hobart -42.5 146.9|Port Arthur -43.0 147.8|Île Flinders* -39.7 148.7'),
]
SEA = [('perth', 'ile-rottnest'), ('darwin', 'iles-tiwi'), ('groote-eylandt', 'nhulunbuy'), ('groote-eylandt', 'ngukurr'), ('ile-kangourou', 'yorke'), ('ile-kangourou', 'adelaide'),
       ('recif-agincourt', 'daintree'), ('recif-agincourt', 'recif-du-coeur'), ('recif-du-coeur', 'airlie-beach'), ('recif-du-coeur', 'ile-heron'), ('ile-heron', 'gladstone'),
       ('kgari', 'bundaberg'), ('kgari', 'gympie'), ('ile-phillip', 'melbourne'), ('ile-phillip', 'cradle-mountain'), ('ile-flinders', 'wilsons-promontory'), ('ile-flinders', 'launceston')]
# Frontières d'États (lon, lat) : méridiens et parallèles, sauf le Murray et le nord-est de la Nouvelle-Galles
TWEED = [(141, -29), (148.96, -29), (149.6, -28.6), (150.4, -28.55), (151.3, -28.75), (151.95, -28.95), (152.0, -28.5), (152.5, -28.3), (153.1, -28.35), (154.5, -28.15)]
MURRAY = [(140.96, -34.02), (141.6, -34.15), (142.2, -34.2), (142.5, -34.7), (143.3, -34.75), (143.6, -35.35), (144.4, -35.75), (144.8, -36.12), (145.6, -35.85), (146.3, -36.0), (147.0, -36.08), (147.5, -35.95), (148.0, -36.05), (148.15, -36.6), (148.2, -36.8), (149.97, -37.5), (151, -38)]
STATE = {
    'WA': [(110, -8), (129, -8), (129, -37), (110, -37)], 'NT': [(129, -8), (138, -8), (138, -26), (129, -26)],
    'SA': [(129, -26), (141, -26), (141, -39), (129, -39)], 'QLD': [(138, -8), (156, -8), (154.5, -28.15)] + TWEED[::-1][1:] + [(141, -26), (138, -26)],
    'NSW': TWEED + [(156, -38), (151, -38)] + MURRAY[::-1][1:] + [(141, -34.02)], 'VIC': MURRAY + [(151, -39.3), (141, -39.3)], 'TAS': [(143, -39.35), (150, -39.35), (150, -45), (143, -45)]}
# Îles trop petites ou récifs : contours dessinés, en kilomètres autour du centre
DRAWN = {
    'Île Rottnest': [(-50, 4), (-38, -14), (-20, -10), (-6, -24), (14, -22), (26, -12), (46, -10), (52, 4), (36, 10), (24, 24), (4, 20), (-12, 26), (-28, 16)],
    'Île Phillip': [(-52, -4), (-40, -18), (-16, -16), (2, -26), (24, -18), (50, -14), (56, 4), (34, 14), (14, 10), (-6, 22), (-30, 16)],
    'Récif Agincourt': [(-60, -110), (-34, -118), (-12, -84), (2, -40), (26, 0), (40, 46), (56, 92), (40, 112), (18, 90), (4, 50), (-22, 20), (-38, -30), (-54, -70)],
    'Récif du Cœur': [(0, 74), (-34, 44), (-66, 10), (-76, -26), (-58, -54), (-30, -60), (-8, -46), (0, -28), (10, -46), (32, -62), (60, -54), (76, -26), (66, 10), (34, 46)],
    'Île Heron': [(-76, -14), (-50, -40), (-10, -50), (36, -44), (72, -18), (78, 12), (48, 36), (6, 46), (-40, 38), (-70, 16)]}

KM = 2200 / 4000 # unités par kilomètre
a1, a2, a0, l0 = map(math.radians, (-18, -36, -26, 134)); sn = (math.sin(a1) + math.sin(a2)) / 2; cc = math.cos(a1) ** 2 + 2 * sn * math.sin(a1); R0 = math.sqrt(cc - 2 * sn * math.sin(a0)) / sn


def proj(p):
    """Albers équivalente, centrée sur l'Australie."""
    la, lo = np.radians(p[:, 1]), np.radians(p[:, 0]); r = np.sqrt(cc - 2 * sn * np.sin(la)) / sn; t = sn * (lo - l0)
    return np.column_stack([r * np.sin(t), -(R0 - r * np.cos(t))]) * 6371 * KM + [1200, 1100]


def P(la, lo): return Point(*proj(np.array([[lo, la]]))[0])


def places():
    for z, _, st, l in Z:
        for s in l.split('|'):
            *n, la, lo = s.split(); n = ' '.join(n); yield n.rstrip('*'), z, st, float(la), float(lo), n.endswith('*')


if __name__ == '__main__':
    L = list(places()); mainland = [(k, e) for k, e in enumerate(L) if not e[5]]
    au = next(g for p, g in topo_cells(fetch_npm('world-atlas', '2.0.2', 'package/countries-10m.json'), 'countries') if p['id'] == '036')
    raw = [p for p in polys(au) if p.centroid.y > -44 and 112 < p.centroid.x < 155]; raw.sort(key=lambda p: -p.area)
    dense = lambda g: shapely.segmentize(g, .25)
    isle = {n: max((p for p in raw if p.contains(Point(x, y))), key=lambda p: p.area) for n, x, y in (('Îles Tiwi', 130.9, -11.6), ('Groote Eylandt', 136.6, -14.0), ('Île Kangourou', 137.2, -35.8), ('K’gari', 153.1, -25.3), ('Île Flinders', 148.1, -40.0))}
    used = list(isle.values()); base = [p for p in raw if p not in used]; main, tas = base[0], base[1]
    base = [main, tas]
    land, st_of = [], []
    for st, b in STATE.items():
        b = Polygon(b); b = b if b.is_valid else shapely.make_valid(b)
        for m in base:
            for q in polys(m.intersection(b)):
                if q.area > .02: land.append(shapely.transform(dense(q), proj)); st_of.append(st)
    land = [multi(polys(shapely.make_valid(g))) for g in land]; total = sum(g.area for g in land); mean = total / len(L)
    cells = [c for c in subdivide(land, mean / 45) if c.area > mean / 4000]; tree = STRtree(land)
    cst = [st_of[int(tree.nearest(c.representative_point()))] for c in cells]; nb = neighbours(cells); own = [-1] * len(cells)
    print(len(L), 'lieux,', len(cells), 'cellules')
    for st in STATE: # chaque État se partage entre ses seuls lieux
        idx = [i for i, s in enumerate(cst) if s == st]; back = {i: j for j, i in enumerate(idx)}; sub = [cells[i] for i in idx]
        ks = [k for k, e in mainland if e[2] == st]; seeds = [min(range(len(sub)), key=lambda j, q=P(L[k][3], L[k][4]): sub[j].distance(q)) for k in ks]
        assert len(set(seeds)) == len(seeds), st
        o = grow(sub, [{back[v]: w for v, w in nb[i].items() if v in back} for i in idx], seeds)
        for j, i in enumerate(idx):
            if o[j] < 0: o[j] = min(range(len(ks)), key=lambda q: sub[j].distance(sub[seeds[q]]))
            own[i] = ks[o[j]]
    shapes = []
    for k, (n, z, st, la, lo, island) in enumerate(L):
        if not island: shapes.append(unary_union([cells[i] for i, o in enumerate(own) if o == k])); continue
        g = affinity.scale(Polygon(DRAWN[n]), KM, KM, origin=(0, 0)) if n in DRAWN else shapely.transform(isle[n], proj)
        f = max(1, math.sqrt(mean * .33 / g.area)); c = g.centroid; p = P(la, lo); shapes.append(affinity.translate(affinity.scale(g, f, f, origin=c), p.x - c.x, p.y - c.y))
    ar = np.array([s.area for s in shapes]); shapes = cartogram(shapes, ar ** .45, rounds=10)
    for k, e in enumerate(L): # une île doit rester détachée de la côte
        if e[5]:
            d, j = min((shapes[k].distance(s), j) for j, s in enumerate(shapes) if j != k)
            if d < 12: print('trop près :', e[0], L[j][0], round(d))
    zones = {}
    for z, n, _, _ in Z: zones.setdefault(z, n)
    terr = [(slug(n), n, z) for n, z, *_ in L]; size = defaultdict(int)
    for _, _, z in terr: size[z] += 1
    out = build('australie', terr, [(z, n, size[z] - 1, None) for z, n in zones.items()], shapes, sea=SEA, tol=4, keep=160, touch=10)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
