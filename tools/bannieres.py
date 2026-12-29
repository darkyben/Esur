"""Bannières des clans : découpe les deux planches de ben.

Usage : python3 tools/bannieres.py franges.jpeg pointes.jpeg   (numpy et Pillow, images de 2688 x 1512)
Écrit public/bannieres/*.webp et la liste des bannières (src/engine/bannieres.ts).
"""
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).parent.parent
OUT = ROOT / 'public/bannieres'
W, H = 96, 114

# Planche (a : franges, b : pointes), numéro de la case (de gauche à droite, puis de haut en bas, à partir de 0), nom du fichier, nom affiché.
# Les doublons, les simples changements de teinte et les dessins ratés sont laissés de côté.
THEMES = {
    'Bretagne et mer': """b58 gwenn-ha-du Gwenn ha Du|b1 hermines Hermines|b8 croix-hermines Croix noire et hermines|b6 triskell Triskell|b33 triskell-rouge Triskell rouge|b48 phare Phare|b55 phare-blanc Phare sur son rocher|b10 goeland Goéland|b30 ancre Ancre|b99 ancre-fer Ancre de fer|b31 ancre-sabres Ancre et sabres|b34 filet Filet de pêche|b53 hamecons Tridents tordus|b75 voilier Voilier|b50 dragon-vert Dragon à deux têtes|a136 dauphin Dauphin|a12 barre Barre à roue""",
    'Compagnons': """b181 pingouin Pingouin|b18 pingouin-ailes Pingouin ailé|b184 poussin Poussin|b177 poussin-surpris Poussin surpris|b191 piano Piano|b195 grand-piano Grand piano|b274 clavier Clavier|b279 lapin Lapin|b287 herisson Hérisson|b243 bestiole Bestiole verte|b205 flammeche Flammèche|b213 etoile-souriante Étoile souriante""",
    'Bêtes': """a0 loup-or Loup d’or|a28 loup-argent Loup d’argent|a37 loup-noir Loup noir|a84 loup-gris Loup gris|a67 loup-blanc Loup blanc|a1 patte Patte de loup|a29 patte-ours Patte d’ours|a4 dragon Dragon|a59 dragon-rouge Dragon sur fond rouge|a8 dragon-serpent Dragon serpent|a48 dragon-long Dragon long|a36 serpent Serpent|a46 ouroboros Ouroboros|a34 cerf Cerf|a62 cerf-argent Cerf d’argent|a81 lion Lion|a54 lion-argent Lion d’argent|a100 cheval Cheval|a40 cavalier Cavalier d’échecs|a160 ours Ours|a137 renard Renard|a139 chauve-souris Chauve-souris|a50 araignee Araignée|a71 taureau Taureau|a254 taureau-noir Taureau noir|a27 taureau-ivoire Taureau sur ivoire|a2 crane-taureau Crâne de taureau|a256 crane-cornu Crâne cornu""",
    'Combat': """a178 epee Épée|a107 epees Épées croisées|a96 epees-noires Épées noires|b259 epee-rocher Épée dans le rocher|b300 glaive Glaive|a57 haches Haches|a113 double-hache Double hache|a112 marteaux Marteaux|a148 fleches Flèches croisées|a172 huit-fleches Huit flèches|a195 fer-lance Fer de lance|a141 poing Poing levé|b303 gantelet Gantelet|a173 casque Casque|b13 heaume Heaume|a74 casque-antique Casque antique|b130 bouclier Bouclier|b108 bouclier-bois Bouclier de bois|a175 tour Tour|a180 pirates Crâne et os|b216 crane Crâne|a332 drapeau Drapeau|a334 etendard Étendard""",
    'Emblèmes': """a331 couronne Couronne|b288 couronne-or Couronne sur fond d’or|a25 fleur-lys Fleur de lys|a253 croix-fleurie Croix fleurie|a289 croix-fleches Croix fléchée|a42 etoile-huit Étoile à huit branches|a198 soleil Soleil|a210 eclair Éclair|a221 trident Trident|a261 trois-anneaux Trois anneaux|a186 noeud Nœud à trois pointes|a249 entrelacs Entrelacs|a274 pyramide Œil et pyramide|a192 oeil Œil en losange|a283 compas Compas|a280 enclume Enclume|a312 engrenage Engrenage|a315 balance Balance|a317 epi Épi de blé|a282 cles Clés croisées|a335 torche Torche|b214 galons Galons""",
    'Magie': """a202 flamme Flamme|a212 feu-vert Feu vert|a205 cercle-runes Cercle runique|a196 rune-bleue Rune bleue|a197 rune-verte Rune verte|a194 givre Étoile de givre|a216 tourbillon Tourbillon|a227 cristal Cristal|a235 cristal-violet Cristal violet|a234 losange Losange d’argent|a228 chapeau Chapeau de sorcier|b260 chapeau-violet Chapeau violet|b261 boule-cristal Boule de cristal|b227 potion Potion|b235 potion-rouge Potion rouge|b257 cube Cube magique|b258 anneau Anneau de lumière|b188 de-rubis Dé de rubis""",
    'Jeux et taverne': """a328 de Dé|a330 de-or Dé d’or|b270 manette Manette|b234 coeur-pixels Cœur en pixels|b162 coeur Cœur|b291 etoile Étoile|b255 coffre Coffre|b256 coffre-ouvert Coffre ouvert|b250 piece Pièce d’or|a286 pieces Piles de pièces|b171 coupe Coupe|a318 chope Chope|b132 chope-mousse Chope qui déborde|b131 chaudron Chaudron|b63 poele Poêle|b67 poulet Poulet rôti|b70 galette Galette|b37 pizza Pizza|b266 burger Burger|b199 gateau Gâteau|b286 part-gateau Part de gâteau|b150 harpe Harpe""",
}
GRILLES = {'a': (28, 24, 23.5, 94.35, 122.2), 'b': (24, 0, 0, 112, 116.3)}
SOMBRES = {('b', 58): 1, ('b', 6): 26}


def silhouette(im, planche, n):
    """La case `n`, ce qui y est dessiné, et le bord gauche du tissu."""
    cols, x0, y0, w, h = GRILLES[planche]; x, y = round(x0 + n % cols * w) + 3, round(y0 + n // cols * h) + 3
    t = im.crop((x, y, x + round(w) - 6, y + round(h) - 6)); v = np.asarray(t).astype(int); fond = np.median(np.concatenate([v[15:, :5], v[15:, -5:]]).reshape(-1, 3), 0)
    clair = np.abs(v - fond).max(2) > 26; clair[:26] |= np.abs(v[:26] - fond).max(2) > 13
    # Le tissu a des bords droits : entre la hampe et les pointes, tout ce qui est entre les deux bords est dedans, même noir.
    a, b = [int(v) for v in np.percentile(np.flatnonzero(clair[35:80].mean(0) > .6), (0, 100))]; r = slice(32, round(h * .68)); clair[r] = False; clair[r, a:b + 1] = True
    if (planche, n) in SOMBRES:
        # Tissu noir sur fond noir : le bas de la bannière prend la forme d'une voisine de même coupe.
        _, c, a2 = silhouette(im, planche, SOMBRES[planche, n]); clair[r.stop:] |= np.roll(c, a - a2, 1)[r.stop:]
    return t, clair, a


def decoupe(im, planche, n):
    """La bannière de la case `n`, sa hampe et ses franges, sans le fond ni son ombre."""
    t, clair, _ = silhouette(im, planche, n)
    # Un seul morceau : ce qui touche le centre ; puis les trous, que le dehors n'atteint pas.
    m = Image.new('L', (t.width + 2, t.height + 2)); m.paste(Image.fromarray((clair * 255).astype('u1')), (1, 1)); ImageDraw.floodfill(m, (m.width // 2, m.height // 2), 128); m = m.point(lambda p: 255 * (p == 128))
    ImageDraw.floodfill(m, (0, 0), 64); m = m.point(lambda p: 255 * (p != 64)).crop((1, 1, t.width + 1, t.height + 1)).filter(ImageFilter.MedianFilter(3)).filter(ImageFilter.GaussianBlur(.6))
    t = Image.merge('RGBA', (*t.split(), m)); g = m.point(lambda p: 255 * (p > 90)).getbbox(); t = t.crop(g); o = Image.new('RGBA', (W, H)); assert t.width <= W and t.height <= H, (planche, n, t.size)
    o.paste(t, ((W - t.width) // 2, 3)); return o


def main(franges, pointes):
    im = {'a': Image.open(franges).convert('RGB'), 'b': Image.open(pointes).convert('RGB')}; OUT.mkdir(parents=True, exist_ok=True)
    for v in OUT.glob('*.webp'): v.unlink()
    pool, jobs, noms, themes = ThreadPoolExecutor(), [], {}, {}
    for t, l in THEMES.items():
        for case, nom, titre in (x.split(' ', 2) for x in l.split('|')):
            nom = 'b-' + nom; assert nom not in noms, nom; noms[nom] = titre; themes.setdefault(t, []).append(nom)
            jobs.append(pool.submit(decoupe(im[case[0]], case[0], int(case[1:])).save, OUT / f'{nom}.webp', quality=88, method=6))
    for j in jobs: j.result()
    (ROOT / 'src/engine/bannieres.ts').write_text("// Écrit par tools/bannieres.py : les bannières proposées aux clans (public/bannieres).\n/** Identifiant et nom. */\nexport const BANNERS: Record<string, string> = {\n" + ''.join(f"  '{a}': '{b}',\n" for a, b in noms.items()) + '};\n/** Les onglets du choix, dans l’ordre. */\nexport const BANNER_THEMES: [string, string[]][] = [\n' + ''.join(f"  ['{t}', '{' '.join(l)}'.split(' ')],\n" for t, l in themes.items()) + '];\n')
    print({t: len(l) for t, l in themes.items()}, len(noms), 'bannières', round(sum(v.stat().st_size for v in OUT.glob('*.webp')) / 1024), 'Ko')


if __name__ == '__main__': main(*sys.argv[1:3])
