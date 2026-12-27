"""Japon : les régions, zones, bonus et liaisons du relevé japon.txt, dessinés à partir des communes réelles.

Contours : jpn-atlas (Global Map Japan 2016, Geospatial Information Authority of Japan).
python3 tools/cartes/japon.py [apercu.svg]
"""
import sys
from geo import *
from shapely import affinity

LL = {}
for p in '''Yurihonjo 39.30 140.15;Oga 39.95 140.10;Akita 39.72 140.12;Mutsu 41.20 141.15;Tsugara 40.70 140.40;Aomori 40.82 140.75;Kashiwazaki 37.25 138.60
Toyama 36.65 137.25;Obama 35.65 136.10;Saku 36.25 138.45;Kita 35.85 137.95;Gujo 35.80 136.90;Ena 35.40 137.45;Fuji 35.35 138.60;Yonago 35.35 133.45;Oda 35.10 132.45
Tsuyama 35.15 134.05;Fukuyama 34.75 133.25;Masuda 34.60 131.85;Shimonoseki 34.15 130.98;Ube 34.05 131.45;Fukutsu 33.68 130.65;Kokura 33.87 130.90;Saga 33.27 130.20;Fukuoka 33.58 130.38
Kurume 33.28 130.60;Mori 42.10 140.45;Hakodate 41.80 140.80;Esashi 41.75 140.30;Kakegawa 34.95 138.05;Kosai 34.85 137.50;Shizuoka 34.98 138.40;Hamamatsu 34.68 137.85;Kure 34.50 132.55
Takehara 34.40 132.95;Hatsukaichi 34.42 132.20;Yanai 34.02 131.95;Hiroshima 34.48 132.42;Oketo 43.60 143.40;Cape Soya 45.20 141.80;Shibetsu 44.35 142.50;Takikawa 43.65 142.10
Rusutsu 42.75 140.85;Hiroo 42.55 143.10;Imakane 42.45 140.05;Shiretoko 43.90 144.60;Nemuro 43.25 144.70;Izumi 32.00 130.40;Makurazaki 31.33 130.35;Kanoya 31.35 130.85;Nagoshima 31.60 130.53
Nanao 37.10 136.90;Kanazawa 36.57 136.66;Hakusan 36.20 136.45;Kyotango 35.50 135.40;Hikone 35.15 136.15;Nabari 34.75 136.15;Shima 34.40 136.65;Owase 34.10 136.10;Kumano 33.70 135.75
Toyooka 35.45 134.75;Fukuchiyama 35.20 135.20;Himeji 34.95 134.60;Gobo 33.85 135.35;Nasu 36.98 139.95;Hitachi 36.75 140.50;Nikko 36.65 139.35;Mito 36.25 140.35;Kujukuri 35.55 140.45
Chiba 35.15 140.05;Kumamoto 32.75 130.75;Amakusa 32.45 130.15;Yatsushiro 32.50 130.75;Kyoto 35.03 135.75;Beppu 33.45 131.35;Oita 33.15 131.75;Nobeoka 32.60 131.55;Hitoyoshi 32.25 130.90
Miyazaki 31.80 131.35;Omuta 33.02 130.75;Hyuga 32.25 131.45;Imabari 34.03 132.98;Matsuyama 33.83 132.77;Iyo 33.60 132.65;Joetsu 36.95 138.15;Omachi 36.50 137.85;Nagano 36.65 138.20
Sasebo 33.15 129.75;Unzen 32.80 130.10;Nagasaki 32.78 129.87;Nagashima 35.10 136.65;Seto 35.25 137.00;Toyota 35.05 137.20;Nagoya 35.12 136.90;Nishio 34.85 137.10;Shibata 38.05 139.45
Niigata 37.90 139.05;Gosen 37.65 139.35;Sanjo 37.60 138.90;Okayama 34.75 133.90;Setouchi 34.72 134.15;Kurashiki 34.60 133.70;Akashi 34.70 135.00;Kobe 34.75 135.25;Nara 34.55 135.90
Osaka 34.68 135.50;Sakai 34.45 135.50;Wakayama 34.20 135.20;Tobetsu 43.25 141.50;Sapporo 43.00 141.35;Iwamizawa 43.10 141.85;Eniwa 42.80 141.55;Tomiya 38.45 140.75;Sendai 38.27 140.87
Iwanuma 38.05 140.80;Tagajo 38.40 141.10;Kanonji 34.10 133.80;Takamatsu 34.30 134.05;Otoyo 33.75 133.50;Tokushima 34.05 134.50;Anan 33.85 134.35;Susaki 33.40 133.10;Muroto 33.45 134.05
Yawatahama 33.40 132.50;Tosashimizu 32.90 132.90;Nikaho 39.00 140.15;Tsuruoka 38.55 139.95;Kurihara 38.75 140.95;Fukushima 37.75 140.60;Koriyama 37.40 140.10;Kitaakita 40.20 140.55
Kuji 40.15 141.50;Miyako 39.55 141.70;Ofunato 39.10 141.55;Kumagaya 36.12 139.25;Joso 35.95 139.85;Saitama 35.88 139.60;Shinjuku 35.72 139.40;Odawara 35.35 139.15;Funabashi 35.72 140.00
Tokyo 35.67 139.74;Yokohama 35.45 139.55'''.replace('\n', ';').split(';'):
    t = p.split(); LL[' '.join(t[:-2])] = (float(t[-2]), float(t[-1]))
# Communes de position connue, pour retrouver la projection du fichier
REF = {'01100': (42.98, 141.30), '01202': (41.90, 140.95), '04100': (38.28, 140.73), '15218': (37.72, 139.25), '22130': (35.0, 137.83), '39201': (33.60, 133.52), '43202': (32.45, 130.72), '46203': (31.40, 130.85), '01214': (45.35, 141.80), '01223': (43.25, 145.35), '30207': (33.75, 135.85), '40202': (33.03, 130.47)}

M = topo_cells(fetch_npm('jpn-atlas', '1.0.2', 'package/japan/japan.json'), 'municipalities')
M = [(p, g) for p, g in M if not g.is_empty and g.area > 0]
code = {}
for p, g in M: code[p['id']] = g if p['id'] not in code else code[p['id']].union(g)


def lea(ll, l0=math.radians(137), p0=math.radians(37)): # équivalente azimutale de Lambert
    p, l = math.radians(ll[0]), math.radians(ll[1]); k = math.sqrt(2 / (1 + math.sin(p0) * math.sin(p) + math.cos(p0) * math.cos(p) * math.cos(l - l0)))
    return [k * math.cos(p) * math.sin(l - l0), -k * (math.cos(p0) * math.sin(p) - math.sin(p0) * math.cos(p) * math.cos(l - l0)), 1]


ref = [c for c in REF if c in code]
A, res, *_ = np.linalg.lstsq(np.array([lea(REF[c]) for c in ref]), np.array([code[c].centroid.coords[0] for c in ref]), rcond=None)
if __name__ == '__main__':
    print('projection retrouvée,', len(ref), 'repères, écart', np.sqrt(np.sum(res) / len(ref)).round(2))
    N, Z, E = read_map('japon.txt'); S = 5
    cells = [affinity.scale(g, S, S, origin=(0, 0)) for _, g in M]
    big = sum(c.area for c in cells); cells = subdivide([c for c in cells if c.distance(Point(425 * S, 330 * S)) < 430 * S], big / len(N) / 28); print(len(cells), 'cellules')
    nb = neighbours(cells); pts = [np.array(lea(LL[n])) @ A * S for n, _ in N]
    seeds = []
    for p in pts: # commune la plus proche, une par région
        seeds.append(min((cells[i].distance(Point(p)) + .02 * cells[i].centroid.distance(Point(p)), i) for i in range(len(cells)) if i not in seeds)[1])
    own = grow(cells, nb, seeds, rounds=20)
    own, bad, miss = fit_best(cells, nb, own, seeds, E, len(N), [sum(c.area for c in cells) / len(N)] * len(N))
    print('à séparer', [(N[a][0], N[b][0]) for a, b in bad]); print('à relier', [(N[a][0], N[b][0]) for a, b in miss])
    for i, o in enumerate(own): # petites îles proches ; les lointaines (Okinawa, Ogasawara…) ne sont pas sur la carte
        if o < 0:
            d, k = min((cells[i].distance(cells[j]), own[j]) for j in range(len(cells)) if own[j] >= 0 and nb[j]); own[i] = k if d < 25 else -1
    shapes = [unary_union([cells[i] for i in range(len(cells)) if own[i] == k]) for k in range(len(N))]
    ar = np.array([s.area for s in shapes]); shapes = cartogram(shapes, ar ** .35)
    ids = [slug(n) for n, _ in N]; links = {i: set() for i in ids}
    for a, b in E: links[ids[a]].add(ids[b]); links[ids[b]].add(ids[a])
    out = build('japon', [(ids[i], n, slug(z)) for i, (n, z) in enumerate(N)], [(slug(z), z, v, None) for z, v in Z], shapes, links=links, tol=5, keep=250, river=7, touch=4)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
