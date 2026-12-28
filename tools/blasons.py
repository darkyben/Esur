"""Blasons des joueurs : découpe les plus beaux écus des deux planches de ben.

Usage : python3 tools/blasons.py gris.jpeg couleurs.jpeg   (numpy et Pillow, images de 2688 x 1512)
Écrit public/blasons/*.webp et la liste des blasons (src/engine/blasons.ts).

Les écus gris (`t-…`) prennent la couleur du joueur : leur fond est rendu transparent, il ne garde que ses ombres,
et l'interface peint la couleur dessous (voir `crest` dans src/client/crest.ts). Les écus peints (`c-…`) restent tels quels.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).parent.parent
OUT = ROOT / 'public/blasons'
W, H = 92, 110  # un écu et sa marge

# Numéro de la case (de gauche à droite, puis de haut en bas, à partir de 0), nom du fichier, nom affiché.
GRIS = """14 lion Lion|147 aigle Aigle|3 loup Loup|4 cerf Cerf|2 ours Ours|79 sanglier Sanglier|54 dragon Dragon|39 griffon Griffon|41 cheval Cheval|34 cavalier Cavalier|150 belier Bélier|73 araignee Araignée|131 serpent Serpent|44 fauve Fauve
24 epees Épées croisées|31 epee Épée|22 marteau Marteau|84 double-hache Double hache|198 hache Hache|12 trident Trident|149 lances Lances croisées|62 casque Casque
33 couronne Couronne|48 tour Tour|111 enclume Enclume|116 cle Clé|18 lys Fleur de lys|218 calice Calice|212 sablier Sablier|32 barre Barre de navire|132 balance Balance|59 plume Plume|267 fer Fer à cheval|210 lanterne Lanterne|101 cloche Cloche|114 engrenage Engrenage
61 arbre Arbre|194 epi Épi|183 feuille Feuille|113 flamme Flamme|219 vagues Vagues|195 montagne Montagne|85 lune Lune|182 soleil Soleil|23 etoile Étoile|160 flocon Flocon
97 ecartele Écartelé|81 sautoir Sautoir|102 chevron Chevron|140 chevrons Chevrons|270 bandes Bandes"""
COULEURS = """0 lion Lion d’or|50 lion-noir Lion noir|33 aigle Aigle d’or|117 aigle-noir Aigle noir|62 faucon Faucon|3 loup Loup|61 renard Loup rouge|2 ours Ours d’or|57 ours-noir Ours noir|5 cerf Cerf|4 ramure Ramure|10 sanglier Sanglier|73 taureau Taureau|32 licorne Licorne|16 cheval Cheval|40 cheval-cabre Cheval cabré|206 dragon Dragon|99 griffon Griffon|29 serpent Serpent|216 araignee Araignée|203 pieuvre Pieuvre|294 chauve-souris Chauve-souris
25 epees Épées croisées|7 epee Épée|26 hache Hache|83 arc Arc|78 casque Casque|64 enclume Enclume|69 torche Torche|198 gantelet Gantelet
111 couronne Couronne|48 tour Tour|209 chateau Château|91 forteresse Forteresse|34 lys Fleur de lys|66 calice Calice|224 balance Balance|303 sablier Sablier|200 ancre Ancre|299 barre Barre de navire|290 coquille Coquille|283 fer Fer à cheval
93 arbre Arbre|131 chene Chêne d’or|88 feuille Feuille|87 gland Gland|94 flamme Flamme|265 montagne Montagne|251 vagues Vagues|98 lune Lune|121 soleil Soleil|60 etoile Étoile|110 flocon Flocon|278 eclair Éclair
18 ecartele Écartelé|191 damier Damier|113 losanges Losanges|116 chevrons Chevrons|194 sautoir Sautoir|38 bande Bande"""
liste = lambda s: [(int(a), b, c) for a, b, c in (x.split(' ', 2) for x in s.replace('\n', '|').split('|'))]


def case(im, n, rangs, seuil):
    """L'écu de la case `n`, calé sur le bord réel de son cadre."""
    w, h = im.width / 24, im.height / rangs; x, y = round(n % 24 * w) + 4, round(n // 24 * h) + 4
    s = np.asarray(im.crop((x, y, x + round(w) - 8, y + round(h) - 8))).max(2) > seuil
    c, r = np.flatnonzero(s.mean(0) > .06), np.flatnonzero(s.mean(1) > .06)
    cx, top = x + (c[0] + c[-1] + 1) / 2, y + r[0]; X, Y = round(cx - W / 2), top - 4
    return np.asarray(im.crop((X, Y, X + W, Y + H))).astype(float)


def gabarit(im, rangs, seuil):
    """Tous les cadres ont la même forme : leur moyenne donne un contour net, sans l'ombre portée ni les défauts d'un écu."""
    m = np.mean([case(im, n, rangs, seuil).max(2) for n in range(24 * (rangs - 1))], 0); m = (m + m[:, ::-1]) / 2
    fond = np.median(m[-6:, :6]); dedans = m > fond + (np.percentile(m[:, 3:9].max(1), 60) - fond) * .5
    plein = np.zeros_like(dedans)
    for y in range(H):
        k = np.flatnonzero(dedans[y])
        if len(k): plein[y, k[0]:k[-1] + 1] = True
    return Image.fromarray((plein * 255).astype('u1'))


def retrait(m, n):
    for _ in range(n): m = m.filter(ImageFilter.MinFilter(3))
    return np.asarray(m.filter(ImageFilter.GaussianBlur(.7))).astype(float) / 255


pas = lambda v, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))


def main(gris, couleurs):
    g, c = (Image.open(f).convert('RGB') for f in (gris, couleurs)); OUT.mkdir(parents=True, exist_ok=True)
    for v in OUT.glob('*.webp'): v.unlink()
    noms = []
    def ecrire(nom, rgb, a): Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).round().astype('u1')).save(OUT / f'{nom}.webp', quality=86, method=6)
    m = gabarit(g, 12, 95); bord = retrait(m, 0); champ = retrait(m, 9)
    # Le métal du fond est plus clair en haut à gauche : on compare chaque écu au fond sombre le plus courant à cet endroit.
    fond = np.percentile([case(g, n, 12, 95).mean(2) for n in range(264)], 30, 0); fond = np.asarray(Image.fromarray(fond.astype('u1')).filter(ImageFilter.GaussianBlur(5))).astype(float)
    for n, nom, titre in liste(GRIS):
        l = case(g, n, 12, 95).mean(2); argent = np.median((l - fond)[champ > .9]) > 40  # fond d'argent, motif sombre
        clair = pas(l - fond, *((8, 34) if argent else (34, 66)))
        ombre = np.clip(1 - l / fond, 0, .85); reflet = np.clip((l - fond) / 160, 0, .2)  # relief du fond, posé sur la couleur
        voile = np.maximum(ombre, reflet); a = clair + (1 - clair) * voile
        teinte = (clair * np.clip(l * 1.18, 0, 250) + (1 - clair) * voile * np.where(reflet > ombre, 255, 0)) / np.maximum(a, 1e-3)
        alpha = champ * a + (1 - champ); v = (teinte * a * champ + l * (1 - champ)) / np.maximum(alpha, 1e-3)
        ecrire('t-' + nom, np.dstack([v] * 3), alpha * bord); noms.append(('t-' + nom, titre))
    m = gabarit(c, 13, 80); bord = retrait(m, 0)
    for n, nom, titre in liste(COULEURS): ecrire('c-' + nom, case(c, n, 13, 80), bord); noms.append(('c-' + nom, titre))
    (ROOT / 'src/engine/blasons.ts').write_text("// Écrit par tools/blasons.py : les blasons proposés aux joueurs (public/blasons).\n/** Identifiant et nom. `t-…` prend la couleur du joueur, `c-…` garde ses propres couleurs. */\nexport const CRESTS: Record<string, string> = {\n" + ''.join(f"  '{a}': '{b}',\n" for a, b in noms) + '};\n')
    p = [v.stat().st_size for v in OUT.glob('*.webp')]; print(len(p), 'blasons', round(sum(p) / 1024), 'Ko, moyenne', round(sum(p) / len(p) / 1024, 1), 'Ko')


if __name__ == '__main__': main(*sys.argv[1:3])
