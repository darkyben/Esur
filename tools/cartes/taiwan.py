"""Taïwan : les régions, zones, bonus et liaisons du relevé taiwan.txt, dessinés à partir des cantons réels.

Contours : taiwan-atlas (ministère de l'Intérieur de Taïwan, données ouvertes).
python3 tools/cartes/taiwan.py [apercu.svg]
"""
import sys
from geo import *
from shapely import affinity

# Zone -> comté, pour départager les homonymes
COUNTY = {'Taipei': 'Taipei City', 'New Taipei': 'New Taipei City', 'Keelung': 'Keelung City', 'Taoyuan': 'Taoyuan City', 'Hsinchu': 'Hsinchu County', 'Hsinchu City': 'Hsinchu City', 'Yilan': 'Yilan County', 'Miaoli': 'Miaoli County',
          'Taichung': 'Taichung City', 'Changhua': 'Changhua County', 'Nantou': 'Nantou County', 'Yunlin': 'Yunlin County', 'Chiayi': 'Chiayi County', 'Chiayi City': 'Chiayi City', 'Tainan': 'Tainan City', 'Xinying Downtown': 'Tainan City',
          'Anping Downtown': 'Tainan City', 'Kaohsiung': 'Kaohsiung City', 'Kaohsiung Port': 'Kaohsiung City', 'Pingtung': 'Pingtung County', 'Pingtung Downtown': 'Pingtung County', 'Hengchun Peninsula': 'Pingtung County', 'Hualien': 'Hualien County',
          'Taitung': 'Taitung County', 'Taitung Coast': 'Taitung County', 'Lanyu': 'Taitung County', 'Lyudao': 'Taitung County'}
# Regroupements : région -> cantons (comté/canton quand le nom ne suffit pas)
GROUP = {
    'Xingang (North Changhua)': 'Changhua County/Shengang', 'North (Hsinchu City)': 'Hsinchu City/North|Hsinchu City/East', 'Jianshi': 'Hsinchu County/Jianshi|Hsinchu County/Wufeng',
    'Greater Zhongshan': 'Keelung City/Zhongshan|Keelung City/Anle|New Taipei City/Wanli', 'Greater Xinyi': "Keelung City/Xinyi|Keelung City/Zhongzheng|Keelung City/Ren'ai", 'Qidu-Nuannuan': 'Keelung City/Qidu|Keelung City/Nuannuan',
    'Shimen': 'New Taipei City/Shimen|New Taipei City/Jinshan', 'Ruifang': 'New Taipei City/Ruifang|New Taipei City/Shuangxi|New Taipei City/Gongliao', 'Hsuehshan Tunnel': 'New Taipei City/Pinglin', 'Shenkeng-Shiding': 'New Taipei City/Shenkeng|New Taipei City/Shiding',
    'New Zhongshan': 'Taipei City/Zhongshan|Taipei City/Datong|Taipei City/Songshan', 'Xinyi-Nangang': 'Taipei City/Xinyi|Taipei City/Nangang', 'New Zhongzheng': "Taipei City/Zhongzheng|Taipei City/Wanhua|Taipei City/Da'an",
    'New Wugu': 'New Taipei City/Wugu|New Taipei City/Bali|New Taipei City/Taishan', 'New Banqiao': 'New Taipei City/Banqiao|New Taipei City/Xinzhuang|New Taipei City/Sanchong|New Taipei City/Luzhou', 'Shuanghe': 'New Taipei City/Zhonghe|New Taipei City/Yonghe', 'Shulin-Yingge': 'New Taipei City/Shulin|New Taipei City/Yingge',
    'Zhunan-Toufen': 'Miaoli County/Zhunan|Miaoli County/Toufen', 'New Luodong': 'Yilan County/Luodong|Yilan County/Wujie', 'Yilan City': 'Yilan County/Yilan|Yilan County/Zhuangwei',
    'Central': 'Taichung City/Central|Taichung City/East|Taichung City/West|Taichung City/South|Taichung City/North', 'Da-an': "Taichung City/Da'an", 'Hemei-Lukang': 'Changhua County/Hemei|Changhua County/Lukang|Changhua County/Xianxi', 'Fuxing-Xiushui': 'Changhua County/Fuxing|Changhua County/Xiushui',
    'Changhua City': 'Changhua County/Changhua|Changhua County/Fenyuan', 'Tianzhong': 'Changhua County/Tianzhong|Changhua County/Shetou', 'New Beidou': 'Changhua County/Beidou|Changhua County/Tianwei', 'Puxin-Yongjing': 'Changhua County/Puxin|Changhua County/Yongjing',
    'Dapi': 'Yunlin County/Dabi', 'New Taixi': 'Yunlin County/Taixi|Yunlin County/Dongshi', 'Anping': 'Tainan City/Anping|Tainan City/West Central|Tainan City/South|Tainan City/East|Tainan City/North',
    'Great Zuoying': 'Kaohsiung City/Zuoying|Kaohsiung City/Nanzi|Kaohsiung City/Gushan', 'New Sanmin': 'Kaohsiung City/Sanmin|Kaohsiung City/Xinxing|Kaohsiung City/Qianjin|Kaohsiung City/Yancheng|Kaohsiung City/Lingya', 'Qijin-Qianzhen': 'Kaohsiung City/Qijin|Kaohsiung City/Qianzhen',
    'New Gangshan': 'Kaohsiung City/Gangshan', 'Great Mituo': "Kaohsiung City/Mituo|Kaohsiung City/Ziguan|Kaohsiung City/Yong'an", 'Hunei-Qieding': 'Kaohsiung City/Hunei|Kaohsiung City/Qieding', 'Liugui': 'Kaohsiung City/Liugui|Kaohsiung City/Maolin',
    'Linbian-Jiadong': 'Pingtung County/Linbian|Pingtung County/Jiadong', 'Fangshan-Shizi': 'Pingtung County/Fangshan|Pingtung County/Shizi', 'Gaoshu': 'Pingtung County/Gaoshu|Pingtung County/Sandimen|Pingtung County/Wutai', 'Neipu': 'Pingtung County/Neipu|Pingtung County/Majia', 'Wanluan': 'Pingtung County/Wanluan|Pingtung County/Taiwu',
    'Xinpi': 'Pingtung County/Xinpi|Pingtung County/Laiyi', 'Fangliao': 'Pingtung County/Fangliao|Pingtung County/Chunri', 'Penghu Islands': 'Penghu County/*', 'Kinmen Islands': 'Kinmen County/Jinning|Kinmen County/Lieyu|Kinmen County/Jincheng|Kinmen County/Jinsha|Kinmen County/Jinhu', 'Matsu Islands': 'Lienchiang County/Nangan|Lienchiang County/Beigan', 'Ludao': 'Taitung County/Ludao',
}
# Cantons partagés entre plusieurs régions : point de départ (lat, lon) de chacune
SPLIT = {
    'Taichung City/Dajia': {'North Dajia': (24.40, 120.66), 'South Dajia': (24.35, 120.61)}, 'New Taipei City/Xindian': {'West Xindian': (24.95, 121.505), 'East Xindian': (24.93, 121.57)}, 'New Taipei City/Wulai': {'East Xindian': (24.8, 121.55)},
    'Taichung City/Heping': {'Heping Rd.': (24.20, 121.0), 'Central Cross-Island Highway': (24.25, 121.28)}, "Nantou County/Ren'ai": {'Renhe Rd.': (24.03, 121.15)},
    'Yilan County/Datong': {'North Cross-Island Highway': (24.62, 121.50), 'Central Cross-Island Highway Yilan': (24.45, 121.37)},
    'Hualien County/Xiulin': {'North Xiulin': (24.28, 121.68), 'Hengshan Tunnel': (24.17, 121.47), 'South Xiulin': (23.93, 121.45)}, 'Taitung County/Haiduan': {'Lidao Tunnel': (23.18, 121.02), 'Haiduan': (23.08, 121.15)},
    'Kaohsiung City/Taoyuan': {'Meishan St.': (23.27, 120.83), 'South Cross-Island Highway Sec. III': (23.13, 120.76)}, 'Kaohsiung City/Namaxia': {'South Cross-Island Highway Sec. III': (23.24, 120.70)},
}
FAR = ('Lienchiang County/Juguang', 'Lienchiang County/Dongyin', 'Kinmen County/Wuqiu') # îlots trop éloignés
FR = {'Central Cross-Island Highway': 'Route du Centre', 'Heping Rd.': 'Heping', 'Hengshan Tunnel': 'Tunnel de Hengshan', 'Central Cross-Island Highway Yilan': 'Route de Yilan', 'Renhe Rd.': 'Renhe', 'North Cross-Island Highway': 'Route du Nord', 'Hsuehshan Tunnel': 'Tunnel de Hsuehshan',
      'Lidao Tunnel': 'Tunnel de Lidao', 'Meishan St.': 'Col de Meishan', 'South Cross-Island Highway Sec. III': 'Route du Sud', 'South Cross-Island Highway': 'Route du Sud', 'Guishan Island': 'Île de Guishan', 'Penghu Islands': 'Îles Penghu', 'Kinmen Islands': 'Îles Kinmen', 'Matsu Islands': 'Îles Matsu',
      'Hengchun Peninsula': 'Presqu’île de Hengchun', 'Kaohsiung Port': 'Port de Kaohsiung', 'Taitung Coast': 'Côte de Taitung', 'Lyudao': 'Ludao'}
DIR = {'North': 'Nord', 'South': 'Sud', 'East': 'Est', 'West': 'Ouest', 'Central': 'Centre'}


def fr(s):
    if s in FR: return FR[s]
    a, _, b = s.partition(' ')
    if a in DIR and b: return f'{b} {DIR[a]}'
    if a in ('New', 'Great', 'Greater') and b and s != 'New Taipei': return b if a == 'New' else 'Grand ' + b
    return DIR.get(s, s.replace(' Downtown', ' centre').replace(' City', ''))


if __name__ == '__main__':
    N, Z, E = read_map('taiwan.txt'); S = 1050; kx = S * math.cos(math.radians(23.7))
    P = lambda la, lo: ((lo - 119) * kx, (25.4 - la) * S)
    towns = topo_cells(fetch_npm('taiwan-atlas', '2021.9.20', 'package/towns-10t.json'), 'towns')
    short = lambda s: re.sub(r' (Township|District|City)$', '', s)
    key = [p['COUNTYENG'] + '/' + short(p['TOWNENG']) for p, _ in towns]; idx = {n: i for i, (n, _) in enumerate(N)}
    # à quelle région va chaque canton
    zone_c = lambda z: COUNTY.get(z) or COUNTY.get(z.partition(' ')[2]); to = {}
    for i, (n, z) in enumerate(N):
        n = f'{n} ({z})' if f'{n} ({z})' in GROUP else n
        if n in GROUP:
            for k in GROUP[n].split('|'):
                for q in (key if k.endswith('*') else [k]):
                    if q.startswith(k.rstrip('*')): to[q] = i
        elif not any(n in d for d in SPLIT.values()) and n != 'Guishan Island': to[zone_c(z) + '/' + short(n)] = i
    unknown = [k for k in to if k not in key]; lost = [k for k in key if k not in to and k not in SPLIT and k not in FAR]; assert not unknown and not lost, (unknown, lost)
    isl = {'Matsu Islands': (25.62, 120.35), 'Kinmen Islands': (24.62, 119.45), 'Penghu Islands': (23.6, 119.62), 'Ludao': (22.66, 121.62), 'Lanyu': (22.1, 121.62), 'Liuqiu': (22.25, 120.27), 'Guishan Island': (24.85, 122.12)}
    land, src, islands = [], [], defaultdict(list)
    for k, (_, g) in zip(key, towns):
        if k in FAR: continue
        g = shapely.transform(g, lambda p: np.column_stack([(p[:, 0] - 119) * kx, (25.4 - p[:, 1]) * S])); i = to.get(k)
        if i is not None and N[i][0] in isl: islands[N[i][0]].append(g); continue
        ps = sorted(polys(g), key=lambda p: -p.area)
        if k == 'Yilan County/Toucheng': islands['Guishan Island'].append(next(p for p in ps if p.centroid.x > P(0, 121.92)[0]))
        for p in ps[:1] + [p for p in ps[1:] if p.area > 150 and p.distance(ps[0]) < 3]: land.append(p); src.append(k)
    mean = sum(p.area for p in land) / len(N); print(len(land), 'cantons')
    # Vraie topologie : les cantons sont recoupés ensemble, puis chaque morceau retrouve son canton
    cells = [c for c in subdivide(land, mean / 22) if c.area > mean / 4000]; tree = STRtree(land); own, seeds = [], [None] * len(N)
    for c in cells:
        q = c.representative_point(); k = src[int(tree.nearest(q))]
        own.append(to[k] if k in to else idx[min(SPLIT[k], key=lambda n: q.distance(Point(P(*SPLIT[k][n]))))])
    for n, gs in islands.items():
        g = unary_union(gs); f = math.sqrt(mean * .55 / g.area); c = g.centroid; x, y = P(*isl[n])
        g = affinity.translate(affinity.scale(g, f, f, origin=c), x - c.x, y - c.y); g = multi([p for p in polys(g) if p.area > mean / 60] or [max(polys(g), key=lambda p: p.area)])
        cells.append(g); own.append(idx[n])
    print(len(cells), 'cellules')
    for i in range(len(N)):
        m = [j for j, o in enumerate(own) if o == i]; u = max(polys(unary_union([cells[j] for j in m])), key=lambda p: p.area).representative_point() if m else None
        assert m, N[i]; seeds[i] = min(m, key=lambda j: cells[j].distance(u))
    nb = neighbours(cells); area = [0.0] * len(N)
    for j, o in enumerate(own): area[o] += cells[j].area
    own, bad, miss = fit_best(cells, nb, own, seeds, E, len(N), [max(a, mean / 3) for a in area])
    print('à séparer', [(N[a][0], N[b][0]) for a, b in bad]); print('à relier', [(N[a][0], N[b][0]) for a, b in miss])
    shapes = [unary_union([cells[j] for j in range(len(cells)) if own[j] == i]) for i in range(len(N))]
    ar = np.array([s.area for s in shapes]); shapes = cartogram(shapes, ar ** .3, rounds=16)
    count = {n: sum(fr(m) == fr(n) for m, _ in N) for n, _ in N}; seen = defaultdict(int); terr = []
    for n, z in N:
        i = slug(n); seen[i] += 1; terr.append((i if seen[i] == 1 else f'{i}-{seen[i]}', fr(n) + (f' ({z.split()[-1]})' if count[n] > 1 else ''), slug(z)))
    ids = [t[0] for t in terr]; links = {i: set() for i in ids}
    for a, b in E: links[ids[a]].add(ids[b]); links[ids[b]].add(ids[a])
    out = build('taiwan', terr, [(slug(z), fr(z), v, None) for z, v in Z], shapes, links=links, tol=5, keep=300, river=7, touch=4)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
