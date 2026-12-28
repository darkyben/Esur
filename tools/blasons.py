"""Blasons des joueurs : découpe les écus des deux planches de ben.

Usage : python3 tools/blasons.py couleurs.jpeg nous.jpeg   (numpy et Pillow, images de 2688 x 1512)
Écrit public/blasons/*.webp et la liste des blasons (src/engine/blasons.ts).

`n-…` : les vingt écus faits pour ben et ses amis. `c-…` : les classiques.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).parent.parent
OUT = ROOT / 'public/blasons'
W, H = 92, 110  # un écu et sa marge

# Numéro de la case (de gauche à droite, puis de haut en bas, à partir de 0), nom du fichier, nom affiché.
COULEURS = """0 lion Lion d’or|50 lion-noir Lion noir|33 aigle Aigle d’or|117 aigle-noir Aigle noir|62 faucon Faucon|3 loup Loup|61 renard Loup rouge|2 ours Ours d’or|57 ours-noir Ours noir|5 cerf Cerf|4 ramure Ramure|10 sanglier Sanglier|73 taureau Taureau|32 licorne Licorne|16 cheval Cheval|40 cheval-cabre Cheval cabré|206 dragon Dragon|99 griffon Griffon|29 serpent Serpent|216 araignee Araignée|203 pieuvre Pieuvre|294 chauve-souris Chauve-souris
25 epees Épées croisées|7 epee Épée|26 hache Hache|83 arc Arc|78 casque Casque|64 enclume Enclume|69 torche Torche|198 gantelet Gantelet
111 couronne Couronne|48 tour Tour|209 chateau Château|91 forteresse Forteresse|34 lys Fleur de lys|66 calice Calice|224 balance Balance|303 sablier Sablier|200 ancre Ancre|299 barre Barre de navire|290 coquille Coquille|283 fer Fer à cheval
93 arbre Arbre|131 chene Chêne d’or|88 feuille Feuille|87 gland Gland|94 flamme Flamme|265 montagne Montagne|251 vagues Vagues|98 lune Lune|121 soleil Soleil|60 etoile Étoile|110 flocon Flocon|278 eclair Éclair
18 ecartele Écartelé|191 damier Damier|113 losanges Losanges|116 chevrons Chevrons|194 sautoir Sautoir|38 bande Bande"""
# Quatre rangées de cinq écus, de gauche à droite.
NOUS = """pingouin-roi Pingouin roi|pingouin-casque Pingouin casqué|pingouin-chevalier Pingouin chevalier|pingouin-pecheur Pingouin pêcheur|pingouin Pingouin
poussin-casque Poussin casqué|poussin-bagarreur Poussin bagarreur|poussin-roi Poussin roi|poussin-soleil Poussin soleil|poussin-banniere Poussin à la bannière
piano-etoiles Piano aux étoiles|piano-notes Clavier et notes|piano-roi Clavier couronné|piano-lys Clavier et clé de sol|piano-aile Piano ailé
hermine-couronne Hermine couronnée|gwenn-ha-du Gwenn ha Du|croix-noire Croix noire aux hermines|hermine-passante Hermine passante|triskell Triskell"""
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


def nous(im):
    """Les vingt écus de la troisième planche, plus grands : découpés à leur taille, puis réduits."""
    L, T = 324, 344; case = lambda r, c: np.asarray(im.crop((x := round((262.4 + 368.8 * c) * 1.344) - L // 2, y := round((44, 314.3, 584.8, 856.5)[r] * 1.344), x + L, y + T))).astype(float)
    e = [case(r, c) for r in range(4) for c in range(5)]
    # Le titre de la planche déborde sur le haut du premier piano : ce coin du cadre est repris au pingouin roi, qui a le même.
    e[10][:34] = e[0][:34]
    d = np.median([np.abs(v - np.median(v[-8:, :40].reshape(-1, 3), 0)).max(2) for v in e], 0); d = (d + d[:, ::-1]) / 2; dedans = d > 38; plein = np.zeros_like(dedans)
    for y in range(T):
        k = np.flatnonzero(dedans[y])
        if len(k) > 3: plein[y, k[0]:k[-1] + 1] = True
    m = np.asarray(Image.fromarray((plein * 255).astype('u1')).filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1))); y0, y1 = np.flatnonzero(plein.any(1))[[0, -1]]; x0, x1 = np.flatnonzero(plein.any(0))[[0, -1]]; print('écu', x1 - x0, y1 - y0)
    for v in e:
        q = Image.fromarray(np.dstack([v, m]).astype('u1')).crop((x0, y0, x1 + 1, y1 + 1)).resize((131, 154), Image.LANCZOS); o = Image.new('RGBA', (138, 165)); o.paste(q, (3, 5)); yield o


def main(couleurs, amis):
    c = Image.open(couleurs).convert('RGB'); OUT.mkdir(parents=True, exist_ok=True)
    for v in OUT.glob('*.webp'): v.unlink()
    noms = []
    def ecrire(nom, titre, im): im.save(OUT / f'{nom}.webp', quality=86, method=6); noms.append((nom, titre))
    for x, im in zip(NOUS.replace('\n', '|').split('|'), nous(Image.open(amis).convert('RGB'))): ecrire('n-' + x.split(' ', 1)[0], x.split(' ', 1)[1], im)
    bord = np.asarray(gabarit(c, 13, 80).filter(ImageFilter.GaussianBlur(.7)))
    for n, nom, titre in liste(COULEURS): ecrire('c-' + nom, titre, Image.fromarray(np.dstack([case(c, n, 13, 80), bord]).astype('u1')))
    (ROOT / 'src/engine/blasons.ts').write_text("// Écrit par tools/blasons.py : les blasons proposés aux joueurs (public/blasons).\n/** Identifiant et nom. `n-…` : faits pour ben et ses amis. `c-…` : classiques. */\nexport const CRESTS: Record<string, string> = {\n" + ''.join(f"  '{a}': '{b}',\n" for a, b in noms) + '};\n')
    p = [v.stat().st_size for v in OUT.glob('*.webp')]; print(len(p), 'blasons', round(sum(p) / 1024), 'Ko, moyenne', round(sum(p) / len(p) / 1024, 1), 'Ko')


if __name__ == '__main__': main(*sys.argv[1:3])
