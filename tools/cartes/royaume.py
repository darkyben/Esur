"""Royaume-Uni : villes et lieux historiques, regroupés par anciens royaumes et provinces.

Contours : Natural Earth 1:10m, admin 1 (domaine public). Shetland et Scilly ne sont pas sur la carte ; l'île de Man non plus (elle n'est pas au Royaume-Uni).
pip install shapely numpy, puis python3 tools/cartes/royaume.py [apercu.svg]
"""
import json, sys
from shapely import affinity, make_valid
from geo import *

# id | nom de la zone | nation | bonus (vide : taille - 1) | lieux « nom latitude longitude »
Z = [l.split('|') for l in '''caithness|Comté des Orcades|Sco||Orcades 59.0 -3.1;Thurso 58.5 -3.6;Wick 58.4 -3.2;Cap Wrath 58.45 -4.75;Dornoch 58.0 -4.3
hebrides|Royaume des Îles|Sco||Lewis 58.2 -6.6;Harris 57.9 -6.85;Uist 57.3 -7.3;Skye 57.35 -6.25
ross|Ross|Sco||Ullapool 57.9 -5.0;Torridon 57.5 -5.4;Dingwall 57.7 -4.5;Loch Ness 57.25 -4.6
dal-riata|Dál Riata|Sco||Fort William 56.85 -4.95;Glenfinnan 56.85 -5.6;Mull 56.45 -6.0;Oban 56.4 -5.3;Inveraray 56.15 -5.1;Islay 55.77 -6.2;Kintyre 55.6 -5.55
moray|Moray|Sco||Inverness 57.42 -4.1;Elgin 57.55 -3.3;Cairngorms 57.2 -3.8;Banff 57.55 -2.65
mar|Mar et Buchan|Sco||Aberdeen 57.2 -2.25;Peterhead 57.5 -2.05;Balmoral 57.05 -3.2;Dunnottar 56.95 -2.4
fortriu|Pays des Pictes|Sco||Scone 56.42 -3.45;Pitlochry 56.75 -3.9;Dundee 56.55 -3.0;Montrose 56.75 -2.65;St Andrews 56.3 -2.95
forth|Lothian et Forth|Sco||Édimbourg 55.92 -3.25;Stirling 56.1 -4.0;Dunfermline 56.1 -3.45;Loch Lomond 56.25 -4.5;Falkirk 55.95 -3.75;Haddington 55.95 -2.75
strathclyde|Strathclyde|Sco||Glasgow 55.86 -4.25;Lanark 55.6 -3.75;Ayr 55.35 -4.6;Kilmarnock 55.6 -4.45;Greenock 55.88 -4.75;Arran 55.58 -5.25
galloway|Galloway|Sco||Stranraer 54.9 -4.95;Kirkcudbright 54.95 -4.15;Dumfries 55.15 -3.6
marches-nord|Marches d’Écosse|Sco||Melrose 55.65 -2.65;Hawick 55.4 -2.75;Peebles 55.6 -3.2
ulster-est|Ulster de l’Est|Nor||Bushmills 55.17 -6.5;Ballymena 54.87 -6.25;Belfast 54.57 -5.95;Downpatrick 54.35 -5.75
ulster-ouest|Ulster de l’Ouest|Nor||Derry 54.95 -7.25;Omagh 54.6 -7.3;Enniskillen 54.35 -7.6;Magherafelt 54.75 -6.7;Armagh 54.35 -6.65
bernicie|Bernicie|Eng||Lindisfarne 55.7 -2.0;Bamburgh 55.58 -1.75;Alnwick 55.35 -1.75;Hexham 55.0 -2.2;Newcastle 54.99 -1.62
durham|Terres de saint Cuthbert|Eng||Durham 54.77 -1.6;Barnard Castle 54.6 -1.95;Hartlepool 54.68 -1.25;Middlesbrough 54.52 -1.2
cumbrie|Cumbrie|Eng||Carlisle 54.9 -2.95;Penrith 54.65 -2.65;Whitehaven 54.55 -3.45;Keswick 54.57 -3.1;Kendal 54.33 -2.65;Barrow 54.2 -3.15
lancastre|Lancastre|Eng||Lancaster 54.05 -2.7;Preston 53.78 -2.75;Blackburn 53.75 -2.4;Liverpool 53.42 -2.93;Manchester 53.48 -2.25
yorkshire|Royaume de Jórvík|Eng||York 53.97 -1.08;Ripon 54.1 -1.6;Richmond 54.35 -1.9;Whitby 54.43 -0.75;Scarborough 54.2 -0.55
elmet|Elmet|Eng||Leeds 53.82 -1.5;Skipton 54.02 -2.05;Halifax 53.72 -1.9;Sheffield 53.4 -1.5;Doncaster 53.53 -1.1
humber|Humber|Eng||Hull 53.78 -0.35;Bridlington 54.05 -0.3;Goole 53.75 -0.85;Scunthorpe 53.6 -0.6
lindsey|Lindsey|Eng||Lincoln 53.23 -0.55;Louth 53.4 0.05;Boston 53.0 -0.05;Grantham 52.9 -0.6
cinq-bourgs|Cinq Bourgs du Danelaw|Eng||Derby 52.95 -1.55;Bakewell 53.2 -1.72;Sherwood 53.2 -1.05;Nottingham 52.97 -1.1;Leicester 52.62 -1.15;Stamford 52.65 -0.65
mercie|Mercie|Eng||Tamworth 52.64 -1.72;Stafford 52.82 -2.12;Stoke 53.03 -2.15;Birmingham 52.47 -1.9;Warwick 52.25 -1.6;Coventry 52.41 -1.48
marches-galles|Marches galloises|Eng||Chester 53.2 -2.8;Shrewsbury 52.75 -2.8;Ironbridge 52.65 -2.45;Ludlow 52.42 -2.75;Hereford 52.05 -2.75
gwynedd|Gwynedd|Wal||Anglesey 53.27 -4.35;Caernarfon 53.07 -4.2;Conwy 53.17 -3.75;Harlech 52.8 -3.95;Pwllheli 52.9 -4.5
powys|Powys|Wal||Wrexham 53.0 -3.0;Ruthin 53.12 -3.35;Welshpool 52.65 -3.3;Rhayader 52.3 -3.4;Brecon 51.97 -3.4
dyfed|Dyfed|Wal||Aberystwyth 52.37 -3.95;Cardigan 52.1 -4.45;St Davids 51.9 -5.1;Pembroke 51.72 -4.85;Carmarthen 51.87 -4.2
morgannwg|Morgannwg|Wal||Swansea 51.67 -3.95;Merthyr 51.72 -3.4;Cardiff 51.5 -3.25;Tintern 51.75 -2.85
hwicce|Hwicce|Eng||Gloucester 51.87 -2.25;Worcester 52.2 -2.2;Cirencester 51.72 -1.95;Stratford 52.15 -1.75
somerset|Somerset|Eng||Bristol 51.48 -2.55;Bath 51.37 -2.45;Glastonbury 51.13 -2.7;Taunton 51.05 -3.15
wessex|Wessex|Eng||Stonehenge 51.17 -1.85;Avebury 51.45 -1.85;Winchester 51.06 -1.3;Basingstoke 51.25 -1.05;Southampton 50.88 -1.5;Portsmouth 50.88 -1.05;Île de Wight 50.68 -1.3
dorset|Dorset|Eng||Dorchester 50.75 -2.45;Corfe 50.7 -2.05;Shaftesbury 50.97 -2.2;Lyme Regis 50.78 -2.85
devon|Devon|Eng||Exeter 50.75 -3.45;Plymouth 50.45 -4.05;Dartmouth 50.4 -3.7;Barnstaple 51.05 -4.0;Okehampton 50.8 -4.1
cornouailles|Cornouailles|Eng||Tintagel 50.68 -4.65;Bodmin 50.45 -4.6;Truro 50.27 -5.0;Penzance 50.15 -5.5
sussex|Sussex|Eng||Chichester 50.87 -0.75;Horsham 51.05 -0.35;Brighton 50.9 -0.05;Hastings 50.95 0.5
kent|Kent|Eng||Canterbury 51.3 1.08;Douvres 51.12 1.15;Rochester 51.38 0.5;Maidstone 51.17 0.5
tamise|Vallée de la Tamise|Eng||Oxford 51.77 -1.3;Reading 51.43 -1.05;Windsor 51.47 -0.7;Aylesbury 51.8 -0.8
londres|Londres|Eng|4|La Cité 51.51 -0.06;Westminster 51.5 -0.16;Greenwich 51.45 0.05;Hampton Court 51.43 -0.35;Guildford 51.23 -0.45
essex|Essex|Eng||Colchester 51.88 0.85;Chelmsford 51.72 0.4;St Albans 51.78 -0.35;Hertford 51.85 0.05;Southend 51.6 0.7
est-anglie|Est-Anglie|Eng||Norwich 52.63 1.2;King’s Lynn 52.72 0.5;Yarmouth 52.6 1.62;Thetford 52.42 0.75;Bury St Edmunds 52.2 0.7;Sutton Hoo 52.13 1.3
angles-milieu|Angles du Milieu|Eng||Cambridge 52.2 0.1;Ely 52.45 0.2;Peterborough 52.58 -0.25;Bletchley 52.02 -0.68;Northampton 52.27 -0.9'''.split('\n')]
SEA = [('orcades', 'thurso'), ('lewis', 'ullapool'), ('uist', 'skye'), ('uist', 'harris'), ('skye', 'torridon'), ('skye', 'glenfinnan'), ('mull', 'oban'), ('mull', 'glenfinnan'), ('islay', 'kintyre'), ('mull', 'islay'), ('arran', 'kintyre'),
       ('arran', 'ayr'), ('bushmills', 'islay'), ('belfast', 'stranraer'), ('anglesey', 'caernarfon'), ('downpatrick', 'anglesey'), ('belfast', 'liverpool'), ('ile-de-wight', 'southampton'), ('ile-de-wight', 'portsmouth'),
       ('cardiff', 'taunton'), ('goole', 'scunthorpe'), ('st-andrews', 'dundee'), ('dunfermline', 'edimbourg')]
# Position réelle des monuments (fiches dans src/engine/maps/royaume.ts), pour contrôler leur région
SITES = {'stonehenge': (51.179, -1.826), 'westminster': (51.499, -.127), 'bushmills': (55.241, -6.512), 'york': (53.962, -1.082), 'orcades': (59.049, -3.343), 'canterbury': (51.28, 1.083),
         'bath': (51.381, -2.36), 'oxford': (51.754, -1.254), 'ironbridge': (52.627, -2.485), 'lindisfarne': (55.669, -1.801), 'lewis': (58.198, -6.745), 'ripon': (54.11, -1.581), 'mull': (56.335, -6.392),
         'sutton-hoo': (52.089, 1.338), 'cambridge': (52.205, .117), 'lincoln': (53.234, -.536), 'stratford': (52.194, -1.708), 'portsmouth': (50.802, -1.11), 'glenfinnan': (56.876, -5.432), 'durham': (54.773, -1.576),
         'penzance': (50.117, -5.478), 'wrexham': (52.97, -3.088), 'sherwood': (53.205, -1.072), 'glastonbury': (51.144, -2.699), 'belfast': (54.608, -5.91), 'tintagel': (50.668, -4.76), 'la-cite': (51.508, -.076),
         'edimbourg': (55.949, -3.2), 'stirling': (56.124, -3.948), 'hexham': (55.013, -2.331), 'caernarfon': (53.139, -4.277), 'windsor': (51.484, -.604), 'douvres': (51.13, 1.321), 'pembroke': (51.677, -4.921),
         'derry': (54.996, -7.322), 'dunnottar': (56.946, -2.197), 'fort-william': (56.797, -5.004), 'whitehaven': (54.454, -3.212), 'greenwich': (51.478, 0), 'bletchley': (51.998, -.741), 'loch-ness': (57.25, -4.5)}
S = 2.14 # unités par km
LON0, LAT0 = -3.2, 55


def px(lat, lon): # équivalente azimutale de Lambert
    p, l, q = math.radians(lat), math.radians(lon - LON0), math.radians(LAT0)
    k = math.sqrt(2 / (1 + math.sin(q) * math.sin(p) + math.cos(q) * math.cos(p) * math.cos(l))) * 6371 * S
    return k * math.cos(p) * math.sin(l), -k * (math.cos(q) * math.sin(p) - math.sin(q) * math.cos(p) * math.cos(l))


def main():
    src = fetch('ne_10m_admin_1.geojson', 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson')
    F = [f for f in json.load(open(src))['features'] if f['properties']['adm0_a3'] == 'GBR' and f['properties']['name'] not in ('Shetland Islands', 'Isles of Scilly')]
    proj = lambda g: shapely.transform(g, lambda P: np.array([px(y, x) for x, y in P]))
    N = ['Sco', 'Eng', 'Wal', 'Nor']; units = [[], [], [], []]
    for f in F: units[N.index(f['properties']['geonunit'][:3])] += polys(make_valid(proj(shape(f['geometry']))))
    nation = [unary_union(u) for u in units]; shapely.prepare(nation)
    cells = subdivide([p for u in units for p in u if p.area > .5], 260)
    cells = [c for c in cells if c.area > .5]
    of = [next((k for k, g in enumerate(nation) if g.contains(c.representative_point())), 1) for c in cells]
    nb = neighbours(cells)
    # Une région reste dans sa nation : les frontières d'Écosse et du pays de Galles sont les vraies
    nb = [{j: L for j, L in m.items() if of[j] == of[i]} for i, m in enumerate(nb)]
    terr, seeds = [], []; tree = STRtree(cells)
    for z, _, k, _, l in Z:
        for p in l.split(';'):
            *n, la, lo = p.split(); n = ' '.join(n); q = Point(px(float(la), float(lo)))
            near = sorted((c for c in tree.query(q, 'dwithin', 60) if of[c] == N.index(k) and c not in seeds and nb[c]), key=lambda c: cells[c].distance(q))
            terr.append((slug(n), n, z)); seeds.append(near[0])
    # Nord de l'Écosse plus vide, Londres plus serrée
    size = [{'londres': .35, 'caithness': 1.5, 'ross': 1.6, 'moray': 1.3, 'dal-riata': 1.2}.get(t[2], {'st-andrews': .6}.get(t[0], 1)) for t in terr]
    own = grow(cells, nb, seeds, size=size, rounds=50)
    for i, o in enumerate(own): # petites îles
        if o < 0: own[i] = min(((cells[i].distance(cells[j]), own[j]) for j in tree.query(cells[i], 'dwithin', 120) if own[j] >= 0 and nb[j]), default=(0, -1))[1] # Rockall et autres rochers perdus : absents
    shapes = [unary_union([cells[i] for i in range(len(cells)) if own[i] == k]) for k in range(len(seeds))]
    shapes0 = shapes; ar = np.array([s.area for s in shapes]); shapes = cartogram(shapes, ar ** .35)
    # Monuments : chacun doit tomber dans la région qui le porte
    for i, (la, lo) in SITES.items():
        q = Point(px(la, lo)); k = min(range(len(shapes0)), key=lambda k: shapes0[k].distance(q))
        if terr[k][0] != i: print('monument mal placé :', i, 'dans', terr[k][0])
    # Archipels lointains agrandis : sinon trop petits pour un doigt
    for k, t in enumerate(terr):
        if t[0] in ('orcades', 'uist', 'skye'): shapes[k] = affinity.scale(shapes[k], *{'skye': (1.15, 1.15)}.get(t[0], (1.3, 1.3)))
    zones = [(z, n, int(v) if v else len(l.split(';')) - 1, None) for z, n, _, v, l in Z]
    out = build('royaume', terr, zones, shapes, sea=SEA, tol=3.2, keep=140, touch=8)
    T = out['territories']
    print('petites régions', [(t['name'], t['r']) for t in T if t['r'] < 17]); print('bbox', out['bbox'])
    if len(sys.argv) > 1: preview(out, sys.argv[1])


if __name__ == '__main__': main()
