"""Pièces de l'habillage fantastique : métal, or, parchemin, médaillons, glyphes.

Tout est calculé ici (aucune image reprise d'ailleurs) : chaque pièce est une forme décrite par sa distance au bord,
changée en relief puis éclairée d'en haut à gauche. Usage : python3 tools/habillage.py  (numpy et Pillow)
"""
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).parent.parent / 'src/client/fantasy'
S, SS = 3, 2          # pixels par unité CSS, puis suréchantillonnage
P = S * SS
FER, FER_CLAIR, PLAQUE = (74, 77, 83), (104, 107, 113), (43, 44, 48)
BRONZE, OR, LAITON, BOIS = (128, 92, 62), (200, 152, 58), (214, 172, 112), (62, 42, 32)
BRONZE_CLAIR = (184, 142, 96)
LUM = np.array([-0.42, -0.72, 0.62]); LUM /= np.linalg.norm(LUM)


def blur(a, r):
    """Flou gaussien séparable, bords prolongés."""
    if r < 0.3: return a
    n = int(np.ceil(r * 3)); k = np.exp(-0.5 * (np.arange(-n, n + 1) / r) ** 2); k /= k.sum()
    for ax in (0, 1):
        q = np.pad(a, [(n, n) if i == ax else (0, 0) for i in (0, 1)], mode='edge')
        a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, q)
    return a


def bruit(shape, tailles, graine, tuile=False):
    """Bruit doux à plusieurs échelles, entre -1 et 1 environ ; `tuile` : raccord sans couture."""
    g, out = np.random.default_rng(graine), np.zeros(shape)
    for t, force in tailles:
        t *= P; n = max(2, round(shape[0] / t)), max(2, round(shape[1] / t)); b = g.normal(size=n)
        if tuile: b = np.tile(b, (3, 3))
        im = Image.fromarray(b.astype('f4')).resize((shape[1] * (3 if tuile else 1), shape[0] * (3 if tuile else 1)), Image.BICUBIC)
        a = np.asarray(im); out += force * (a[shape[0]:2 * shape[0], shape[1]:2 * shape[1]] if tuile else a)
    return out


class Piece:
    def __init__(s, w, h, graine=1):
        s.w, s.h, s.g = w, h, graine
        s.y, s.x = np.mgrid[0:h * P, 0:w * P]; s.x = (s.x + .5) / P; s.y = (s.y + .5) / P
        s.rgb = np.zeros((h * P, w * P, 3)); s.a = np.zeros((h * P, w * P))

    # --- Formes : distance signée, négative à l'intérieur
    def octo(s, m, c):
        """Rectangle à marge m, coins coupés de c."""
        dx, dy = np.abs(s.x - s.w / 2) - (s.w / 2 - m), np.abs(s.y - s.h / 2) - (s.h / 2 - m)
        return np.maximum(np.maximum(dx, dy), (dx + dy + c) / np.sqrt(2))
    def rond(s, x, y, r): return np.hypot(s.x - x, s.y - y) - r
    def poly(s, pts):
        d, inside = np.full(s.x.shape, 1e9), np.zeros(s.x.shape, bool)
        for (ax, ay), (bx, by) in zip(pts, pts[1:] + pts[:1]):
            ex, ey, px, py = bx - ax, by - ay, s.x - ax, s.y - ay
            t = np.clip((px * ex + py * ey) / (ex * ex + ey * ey), 0, 1); d = np.minimum(d, np.hypot(px - ex * t, py - ey * t))
            if ay != by: inside ^= ((ay > s.y) != (by > s.y)) & (s.x < ex * (s.y - ay) / (by - ay) + ax)
        return np.where(inside, -d, d)

    # --- Peinture
    def pose(s, rgb, alpha):
        s.rgb = rgb * alpha[..., None] + s.rgb * (1 - alpha[..., None]); n = alpha + s.a * (1 - alpha)
        s.a = n
    def ombre(s, d, r=1.2, dy=.8, force=.7):
        a = np.clip(.5 - d * P, 0, 1); a = np.roll(a, round(dy * P), 0); a = np.clip(blur(a, r * P) * force, 0, 1)
        # Fusion correcte même sur fond transparent : l'ombre est noire.
        n = a + s.a * (1 - a); s.rgb = np.where(n[..., None] > 1e-4, s.rgb * (s.a * (1 - a) / np.maximum(n, 1e-4))[..., None], 0); s.a = n
    def metal(s, d, couleur, biseau=1.5, relief=1.0, grain=.05, eclat=.5, creux=False, trait=.45, usure=.12, bosse=False):
        """Pose une pièce de métal : contour sombre, biseau éclairé, grain et arêtes usées."""
        if trait: s.plat(d - trait, (14, 13, 14))
        u = np.clip(-d / biseau, 0, 1); h = (np.sqrt(np.clip(1 - (1 - u) ** 2, 0, 1)) if bosse else u) * biseau * relief * (-1 if creux else 1)
        n = bruit(d.shape, [(9, .5), (2.6, .35), (.8, .25)], s.g); s.g += 1
        h = blur(h, .12 * P) + n * grain
        gy, gx = np.gradient(h, 1 / P); nz = 1 / np.sqrt(gx ** 2 + gy ** 2 + 1); dif = np.clip((-gx * LUM[0] - gy * LUM[1] + LUM[2]) * nz, 0, None)
        hv = np.array([LUM[0], LUM[1], LUM[2] + 1]); hv /= np.linalg.norm(hv); spe = np.clip((-gx * hv[0] - gy * hv[1] + hv[2]) * nz, 0, None) ** 26
        c = np.array(couleur, float) * (.36 + 1.03 * dif[..., None]) * (1 + n[..., None] * usure)
        c += (np.array(couleur) * .55 + 90)[None, None] * (spe * eclat)[..., None]
        s.pose(np.clip(c, 0, 255), np.clip(.5 - d * P, 0, 1))
    def plat(s, d, couleur, alpha=1.0): s.pose(np.broadcast_to(np.array(couleur, float), s.rgb.shape), np.clip(.5 - d * P, 0, 1) * alpha)
    def rivet(s, x, y, r, couleur=FER_CLAIR): s.ombre(s.rond(x, y, r), .5, .4, .8); s.metal(s.rond(x, y, r), couleur, r, .9, .01, .8, bosse=True, trait=.35)
    def halo(s, d, couleur, r, force):
        """Lumière chaude posée sur une surface déjà peinte."""
        q = np.exp(-(np.clip(d, 0, None) / r) ** 2) * force; s.rgb = np.clip(s.rgb + np.array(couleur, float) * q[..., None], 0, 255)
    def coins(s, f):
        for sx in (0, 1):
            for sy in (0, 1): f(lambda x, y, sx=sx, sy=sy: (s.w - x if sx else x, s.h - y if sy else y))
    def garde(s, nom, q=88):
        a = np.dstack([np.clip(s.rgb, 0, 255), s.a * 255]); im = Image.fromarray(a.round().astype('u1')).resize((s.w * S, s.h * S), Image.LANCZOS)
        if s.a.min() > .999: im = im.convert('RGB')
        im.save(OUT / f'{nom}.webp', quality=q, method=6, alpha_quality=90); print(f'{nom:14}{im.width}x{im.height}  {(OUT / (nom + ".webp")).stat().st_size / 1024:.1f} Ko')


def fissures(p, liste):
    """Petites entailles : un trait sombre, un reflet dessous."""
    for pts in liste:
        for (ax, ay), (bx, by) in zip(pts, pts[1:]):
            ex, ey = bx - ax, by - ay; t = np.clip(((p.x - ax) * ex + (p.y - ay) * ey) / (ex * ex + ey * ey), 0, 1)
            for dy, col, al in ((.45, (120, 116, 110), .22), (0, (8, 8, 9), .75)): p.plat(np.hypot(p.x - ax - ex * t, p.y - dy - ay - ey * t) - .28 * (1 - t * .5), col, al)


def equerre(p, t, L, e, couleur, r):
    """Coin en équerre avec rivet, sur les quatre angles."""
    def f(m):
        pts = [m(0, 1.2), m(1.2, 0), m(L, 0), m(L - e * .55, e * .8), m(e * 1.05, e * 1.05), m(e * .8, L - e * .55), m(0, L)]
        d = p.poly([(x, y) for x, y in ((a + (t if a < p.w / 2 else -t), b + (t if b < p.h / 2 else -t)) for a, b in pts)])
        p.ombre(d, .9, .7, .8); p.metal(d, couleur, 1.1, .9, .06, .5); x, y = m(t + e * .52, t + e * .52); p.rivet(x, y, r)
    p.coins(f)


def cadre():      # grand panneau : fer sombre, bordure de bronze, équerres rivetées
    p = Piece(64, 64, 3); d = p.octo(1.6, 1.2); p.ombre(d, 1, .6, .6)
    p.metal(d, BRONZE, 1.1, .8, .05, .45); p.metal(d + 3, FER, .8, .8, .04, .3); p.metal(d + 4.8, PLAQUE, 1.2, -.5, .035, .12, usure=.05)
    equerre(p, .5, 19, 9.6, BRONZE, 2); p.garde('cadre')

def pointe():     # chevron de bronze au milieu du bandeau
    p = Piece(44, 9, 8); f = [(1, 5.4), (12, 5.4), (22, 1.2), (32, 5.4), (43, 5.4), (43, 8), (32, 8), (22, 4.2), (12, 8), (1, 8)]
    d = p.poly(f); p.plat(p.poly([(12, 8), (22, 3), (32, 8), (32, 9), (12, 9)]), (30, 31, 35)); p.ombre(d, .5, .5, .6); p.metal(d, BRONZE, 1.1, .8, .05, .45); p.garde('pointe')

def badge():      # compteur : filet de bronze, petits coins de fer
    p = Piece(48, 36, 12); d = p.octo(1.8, 1); p.ombre(d, .8, .6, .6)
    p.metal(d, BRONZE, .8, .9, .05, .45); p.metal(d + 2.2, PLAQUE, 1, -.5, .035, .12, usure=.05); equerre(p, .3, 11, 6.2, FER_CLAIR, 1.35); p.garde('badge')

def bouton_or():  # plaque d'or dans une monture de fer
    p = Piece(64, 48, 20); d = p.octo(1.2, 6); p.ombre(d, 1, .7, .7); p.metal(d, FER, 1.6, .9, .07, .4)
    def patte(m):
        q = p.poly([m(1.2, 6.6), m(6.6, 1.2), m(17, 1.2), m(15, 5), m(8, 5), m(5, 8), m(5, 15), m(1.2, 17)]); p.metal(q, FER_CLAIR, 1.1, .8, .06, .4)
    p.coins(patte); i = p.octo(5, 4); p.ombre(i, .7, .2, .9); p.metal(i, OR, 1.6, .85, .012, .55, usure=.05); p.metal(i + 2, (192, 143, 50), .6, -.7, .008, .15, trait=0, usure=.02)
    p.garde('bouton-or')

def bouton_fer(): # plaque de fer sertie de bronze
    p = Piece(48, 48, 30); d = p.octo(1.2, 4.2); p.ombre(d, .9, .7, .65); p.metal(d, BRONZE, 1, .9, .05, .5); p.metal(d + 2.6, FER, .9, .8, .04, .3); p.metal(d + 3.9, (50, 51, 56), 1, -.5, .012, .12, usure=.03); p.garde('bouton-fer')

def parchemin():  # feuille déchirée dans un cadre de fer ; le centre est une tuile à part
    t = Piece(120, 120, 41); n = bruit(t.x.shape, [(40, .5), (14, .35), (3, .18), (.7, .16)], 41, True)
    base = np.array((203, 176, 133), float); t.pose(np.clip(base * (1 + .035 * n[..., None]), 0, 255), np.ones(t.x.shape)); t.garde('parchemin', 80)
    p = Piece(84, 84, 42); d = p.octo(1.2, 1.5); p.ombre(d, 1, .6, .6); p.metal(d, FER, 1.3, .9, .06, .4); p.metal(d + 3.2, BOIS, .8, -.8, .05, .1)
    n = bruit(p.x.shape, [(7, .9), (2.4, .75), (.9, .3)], 44); feuille = d + 6 + np.clip(n, -1.6, 1.6) * .85
    p.ombre(feuille, .8, .5, .8); g = np.exp(np.clip(feuille, -99, 0) / 3.4)[..., None]; m = bruit(p.x.shape, [(3, .18), (.7, .16)], 45)[..., None]
    p.pose(np.clip(base * (1 + .035 * m) * (1 - .38 * g) + np.array((14, 2, -10)) * g, 0, 255), np.clip(.5 - feuille * P, 0, 1))
    p.plat(np.abs(feuille + .35) - .22, (232, 208, 164), .5); equerre(p, .5, 19, 9, FER_CLAIR, 1.75); p.garde('feuille')

def fer():        # tuile de fond des grands panneaux
    p = Piece(128, 128, 50); n = bruit(p.x.shape, [(42, .6), (12, .35), (2.5, .2), (.6, .2)], 50, True)
    p.pose(np.clip(np.array((34, 37, 42), float) * (1 + .075 * n[..., None]), 0, 255), np.ones(p.x.shape)); p.garde('fer', 95)

def medaillons():
    for nom, bord, fond, clou, lueur in (('fer', FER_CLAIR, (56, 55, 57), BRONZE, 0), ('bronze', (150, 106, 66), (72, 58, 48), LAITON, .12), ('or', (206, 158, 76), (122, 86, 38), (236, 196, 112), .45)):
        p = Piece(52, 52, 60); c = 26; r = p.rond(c, c, 24.4); p.ombre(r, 1, .6, .7); p.metal(r, bord, 1.5, .9, .05, .45)
        p.metal(p.rond(c, c, 19.8), (30, 28, 28), .8, -.8, .03, .1); f = p.rond(c, c, 18.3); p.metal(f, fond, 1, .7, .05, .25, usure=.16)
        if lueur: p.halo(np.hypot(p.x - c, p.y - 38), (150, 100, 24), 15, lueur)
        fissures(p, [[(26.4, 8.2), (26, 10.6), (26.8, 12)], [(11.6, 15.4), (13.6, 16.6)], [(40.8, 15), (39, 16.4)]])
        for k in range(8): p.rivet(c + 22 * np.sin(k * np.pi / 4), c + 22 * np.cos(k * np.pi / 4), 1.25, clou)
        p.garde('medaillon-' + nom)

def courbe(pts, n=14):
    """Quadratiques enchaînées : [départ, (contrôle, arrivée), ...]."""
    out = [pts[0]]; a = pts[0]
    for q, b in pts[1:]:
        out += [tuple((1 - t) ** 2 * a[i] + 2 * t * (1 - t) * q[i] + t * t * b[i] for i in (0, 1)) for t in np.linspace(0, 1, n + 1)[1:]]; a = b
    return out

def glyphes():
    def finir(p, formes, nom, col=LAITON):
        for d in formes: p.ombre(d, .9, .9, .85)
        for d in formes: p.metal(d, col, 1.5, .75, .03, .4, trait=.6)
        p.garde(nom, 90)
    p = Piece(36, 36, 70); oeil = p.poly(courbe([(2, 18), ((18, 2.5), (34, 18)), ((18, 33.5), (2, 18))])[:-1]); r = p.rond(18, 18, 6.4)
    p.ombre(oeil, .9, .9, .85); p.metal(oeil, LAITON, 1.3, .75, .03, .4, trait=.6); p.metal(oeil + 2.4, (44, 36, 31), .8, -.6, .03, .05); p.metal(r, LAITON, 1.1, .8, .03, .5, trait=.5); p.metal(p.rond(18, 18, 3.9), (40, 32, 28), .6, -.6, .02, .05); p.metal(p.rond(16.2, 15.8, 1.9), (250, 222, 160), .9, .7, .01, .5, trait=.3); p.garde('glyphe-oeil', 90)
    p = Piece(36, 36, 74); chev = p.poly([(18, 1.5), (33, 18.6), (18, 13.4), (3, 18.6)])
    tour = p.poly([(10.4, 18.6), (13.6, 18.6), (13.6, 20.8), (16.2, 20.8), (16.2, 18.6), (19.8, 18.6), (19.8, 20.8), (22.4, 20.8), (22.4, 18.6), (25.6, 18.6), (25.6, 24.6), (24.4, 25.6), (25.4, 34.4), (20.6, 34.4), (20.2, 30), (18, 27.6), (15.8, 30), (15.4, 34.4), (10.6, 34.4), (11.6, 25.6), (10.4, 24.6)])
    finir(p, [chev, tour], 'glyphe-tour')
    p = Piece(36, 36, 78); corps = p.poly(courbe([(8.4, 33), ((9.4, 13.4), (23.4, 11.8))]) + [(22, 6.6), (35, 12.4), (24.6, 21.4), (24, 16.4)] + courbe([(24, 16.4), ((13.6, 17.4), (12, 33))])[1:])
    plumes = [p.poly([(8.4, 21.5), (8, 29), (2.6, 33.6), (3, 26)]), p.poly([(12.8, 23), (12.2, 30.4), (16.4, 35), (17.2, 27.4)])]; finir(p, plumes + [corps], 'glyphe-fleche')
    p = Piece(28, 28, 82); ecu = p.poly(courbe([(5, 5), ((10, 5.6), (14, 2.6)), ((18, 5.6), (23, 5)), ((24.4, 19), (14, 26)), ((3.6, 19), (5, 5))])[:-1]); p.ombre(ecu, .7, .6, .8); p.metal(ecu, (150, 112, 66), 1.2, .8, .04, .4, trait=.5); p.metal(ecu + 2, (92, 68, 46), .8, .5, .04, .2, trait=.3)
    lame = p.poly([(25.6, 2), (26.2, 6.6), (12.6, 20), (9.4, 16.8), (22.6, 2.8)]); garde_ = p.poly([(5.8, 14.6), (7.6, 13), (15, 20.6), (13.4, 22.4)]); manche = p.poly([(8, 18.4), (9.8, 20.2), (5, 25.4), (2.8, 23.2)])
    for d, c in ((manche, (120, 84, 52)), (lame, (236, 208, 156)), (garde_, LAITON)): p.ombre(d, .6, .5, .9); p.metal(d, c, 1, .7, .02, .4, trait=.45)
    p.garde('glyphe-armes', 90)
    # Onglets
    p = Piece(28, 28, 90); hampe = p.poly([(4, 3.4), (6.2, 2.6), (12, 25.6), (9.6, 26.2)]); toile = p.poly(courbe([(7.4, 4.4), ((12, 1.6), (16, 4.6)), ((20, 7), (26.4, 4))]) + [(23.4, 9.6), (27, 15)] + courbe([(27, 15), ((21, 17.6), (17, 15)), ((14, 13), (10.2, 15.6))])[1:]); finir(p, [toile, hampe], 'glyphe-drapeau', BRONZE_CLAIR)
    p = Piece(28, 28, 93); finir(p, [p.poly([(3, 6.4), (13.4, 3.4), (18.6, 21), (8.2, 24.2)]), p.poly([(12.6, 6), (24.6, 6), (24.6, 25.4), (12.6, 25.4)])], 'glyphe-cartes', BRONZE_CLAIR)
    p = Piece(28, 28, 96); m = lambda q: [(28 - x, y) for x, y in q]
    e = [[(2.6, 2.4), (7.4, 3.4), (20.4, 17.4), (17.6, 20.2), (3.6, 7.2)], [(14.8, 21.4), (21.6, 14.6), (23.4, 16.4), (16.6, 23.2)], [(20, 21.6), (21.8, 19.8), (26, 24), (24.2, 25.8)]]; finir(p, [p.poly(m(q)) for q in e] + [p.poly(q) for q in e], 'glyphe-epees', BRONZE_CLAIR)
    p = Piece(28, 28, 99); feuille = p.poly([(5.6, 6), (22.4, 6), (22.4, 22), (5.6, 22)]); rouleaux = [p.poly([(2.4, y), (25.6, y), (25.6, y + 4.6), (2.4, y + 4.6)]) for y in (3, 20.4)]
    p.ombre(feuille, .9, .9, .85); p.metal(feuille, BRONZE_CLAIR, 1.2, .6, .05, .3, trait=.6)
    for y, x1 in ((10.6, 19), (13.6, 17), (16.6, 19)): p.plat(p.poly([(9, y), (x1, y), (x1, y + 1.2), (9, y + 1.2)]), (48, 34, 24), .85)
    for d in rouleaux: p.ombre(d, .5, .5, .8); p.metal(d, BRONZE_CLAIR, 2, .8, .03, .4, trait=.5, bosse=True)
    p.garde('glyphe-rouleau', 90)
    p = Piece(28, 28, 102); finir(p, [p.poly([(12.4, 1.8), (15.6, 1.8), (15.6, 6), (12.4, 6)]), p.rond(14, 23.6, 2.7), p.poly(courbe([(14, 3.8), ((21.4, 4.4), (21.6, 12.4)), ((21.6, 18), (25, 21.6))]) + courbe([(3, 21.6), ((6.4, 18), (6.4, 12.4)), ((6.6, 4.4), (14, 3.8))])[:-1])], 'glyphe-cloche', BRONZE_CLAIR)
    p = Piece(28, 28, 105); finir(p, [p.poly([(2.8, 7.4), (9, 13.4), (14, 3), (19, 13.4), (25.2, 7.4), (23, 20.4), (5, 20.4)]), p.poly([(5, 22), (23, 22), (23, 25.6), (5, 25.6)]), p.rond(2.9, 6.4, 1.9), p.rond(14, 3, 2), p.rond(25.1, 6.4, 1.9)], 'glyphe-couronne', BRONZE_CLAIR)
    p = Piece(28, 28, 104); ecu = p.poly(courbe([(3.6, 5), ((9, 5.6), (14, 2)), ((19, 5.6), (24.4, 5)), ((26, 19.6), (14, 26.4)), ((2, 19.6), (3.6, 5))])[:-1]); p.ombre(ecu, .9, .9, .85); p.metal(ecu, BRONZE_CLAIR, 1.3, .8, .04, .4, trait=.6); p.metal(ecu + 2.4, (118, 84, 54), .8, -.6, .04, .2, trait=.3); p.garde('glyphe-ecu', 90)
    p = Piece(120, 9, 105); finir(p, [p.poly([(1, 4), (52, 3.6), (52, 5.4), (1, 5)]), p.poly([(119, 4), (68, 3.6), (68, 5.4), (119, 5)]), np.abs(p.poly([(60, .8), (63.8, 4.5), (60, 8.2), (56.2, 4.5)]) + 1) - .75], 'filet', BRONZE_CLAIR)

if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    for f in (cadre, pointe, badge, bouton_or, bouton_fer, parchemin, fer, medaillons, glyphes): f()
    print('Total', round(sum(f.stat().st_size for f in OUT.glob('*.webp')) / 1024), 'Ko')
