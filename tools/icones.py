"""Banque d'icônes : découpe les trois planches de ben en petites images nommées d'après ce qu'elles montrent.

Usage : python3 tools/icones.py peuples.jpeg pouvoirs.jpeg objets.jpeg   (numpy et Pillow, images de 2688 x 1512)
Écrit public/icones/*.webp, le type des noms (src/client/icones.ts) et l'index illustré (docs/icones.md, docs/icones.jpg).
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).parent.parent
OUT = ROOT / 'public/icones'
E = 1.344  # les coordonnées ci-dessous sont relevées sur une planche large de 2000

MODES = """assaut-chateau banniere-rouge chateau-epees chateau-couronne trone colline-couronne canon catapulte porte-en-ruine lames-en-feu crane-en-feu duel-gantelets
crane-en-feu campagne-en-feu gantelet-en-feu carte-campagne chaine-brisee-torche banniere-flamme ecu-epees ecu-epees bouclier-fleches fort-bouclier drapeau-conquis alliance
orc haches-croisees casque-cornu arc lune-etoile feuillage arbre enclume-marteau marteaux-croises nain montagne-runes embleme-aigle
oiseau-etoile fleches-croisees tete-aigle epis besace porte-ronde fer-a-cheval lanterne-arc blason-lion tour-couronne lion casque-etendards
main-squelette sablier-aile feu-et-eau oeil-esprit tridents-vagues pieuvre engrenage-cle gobelin ours patte cristal-arcane grimoire-sceptre""".split()
TACTIQUE = 'couronne etoile epees-croisees fleche chateau aile bouclier-or marteau corne marteau casque ecu-vert ecu-rouge ecu-bleu sceau-soleil rune engrenage oeil-argent'.split()
POUVOIRS = """renfort-plus-1 attaque-multiple mobilisation logistique embuscade avant-garde retraite sacrifice
dissimulation brouillard espionnage contre-espionnage infiltration sabotage illusion revelation
ferveur provocation inspiration intimidation malediction benediction mutation sangsue""".split()
SIGNES = 'rune rune plus-1 plus-2 moins-1 fois-2 sablier cadenas cle botte-ailee bouclier-eclate bouclier-fendu flamme oeil chevrons ecu'.split()
OBJETS = """plus-1 plus-2 plus-3 plus-4 plus-5 moins-1 moins-2 fois-2 fois-3 niveau-1 niveau-2 niveau-3 niveau-4 niveau-5 chevrons-haut chevrons-haut-triple chevrons-bas-triple cycle cycle drapeaux-croises
epees-croisees dague couteau pointe-de-lance lance masse-a-pointes hache-de-guerre elephant epee-de-feu dague-sanglante gantelet poing-de-fer poing-eclat lame-cercle-de-feu cible-crane arme-lourde hache hache bouclier-brise casque-perce
troupe bottes-de-fer bottes fer-a-cheval drapeau ailes fleche-ailee etendards etendards forteresse-or chateau-drapeau gardes armee tour tour-en-ruine tour-en-ruine charrette chariot navire pont
bouclier bouclier-or bouclier bouclier-rond bouclier-a-pointes mur palissade palissade barricade panneau-fleche herse porte cadenas-de-fer cadenas-or chaine chaine verrou enclume chateau tour
capuche oeil-cache fumee serrure cadenas-or cadenas-or cle cle-de-fer main-ombre main-ombre dague-ombre pas-ombre traces-de-pas levres murmure masque brume nuages toile-araignee corde
oeil oeil-rayonnant oeil-or longue-vue rose-des-vents carte-ancienne torche phare phare feu-de-camp flamme-or rose-des-vents arbalete epee-courte hibou aigle aigle etoile-filante orage rune
couronne couronne sceptre lion lion corne-de-guerre trompette drapeau torche aureole soleil soleil soleil-plein etoile-eclat bouclier-etoile poing-leve poing-leve etoile embleme-aile embleme-aile
rune rune rune spirale sceau-violet orbe-violette sceau-rouge griffes entrelacs-violet esprit-bleu etoile-de-glace sceau-cristal sceau-serrure eclats-or sceau-argent foudre-bleue soleil-argent sceau-or sceau-or ailes-lune
rune rune tourbillon tourbillon oeil-violet boule-de-cristal cristal flamme goutte eclair tornade rocher eclipse lune etoile-eclat potion parchemin parchemin-scelle baguette main-ouverte
chaine-brisee cercle-epines ronces racines crane os-croises poison serpent main-sanglante chair main-sanglante main-sanglante sablier horloge horloge-retour coeur-brise coeur-brise bombe bombe piege
piece coffre cle ble marteaux-croises balance boussole bourse corne-abondance corne-abondance bourse provisions pain pain feu-de-camp lanterne banniere banniere poignee-de-main balance""".split()

noms = []
def libre(n):
    """Un dessin en double garde le même nom, suivi d'un numéro."""
    k, r = 1, n
    while r in noms: k += 1; r = f'{n}-v{k}'
    noms.append(r); return r

def cadre(im, x, y, w, taille):
    """Cale la découpe sur le bord réel du cadre, à quelques pixels près, puis arrondit un rien les coins."""
    m = 9; x, y, w = x * E, y * E, w * E; X, Y = round(x) - m, round(y) - m; z = round(w) + 2 * m
    a = np.asarray(im.crop((X, Y, X + z, Y + z)).convert('RGB')).astype(int).sum(2); s = a > 150
    c, l = s[z // 5:-z // 5].mean(0) > .5, s[:, z // 5:-z // 5].mean(1) > .5
    (x0, x1), (y0, y1) = ((np.flatnonzero(v)[0], np.flatnonzero(v)[-1] + 1) for v in (c, l))
    if abs(x1 - x0 - w) > 8 or abs(y1 - y0 - w) > 8: print('  bord incertain', noms[-1], x1 - x0, y1 - y0, round(w)); x0 = y0 = m; x1 = y1 = m + round(w)
    t = im.crop((X + x0, Y + y0, X + x1, Y + y1)).resize((taille, taille), Image.LANCZOS)
    k = Image.new('L', (taille * 4,) * 2); ImageDraw.Draw(k).rounded_rectangle((0, 0, taille * 4 - 1, taille * 4 - 1), taille * .16, fill=255); t.putalpha(k.resize((taille, taille), Image.LANCZOS)); return t

def signe(im, x, y):
    """Signe sans cadre : le fond sombre devient transparent."""
    c = im.crop(tuple(round(v * E) for v in (x - 32, y - 29, x + 32, y + 29))); a = np.asarray(c).astype(float); f = np.median(a.reshape(-1, 3), 0); d = np.abs(a - f).max(2)
    al = np.clip((d - 14) / 45, 0, 1); rgb = np.clip((a - f * (1 - al[..., None])) / np.maximum(al[..., None], .05), 0, 255)
    o = Image.fromarray(np.dstack([rgb, al * 255]).astype('u1')); b = Image.fromarray(((al > .3) * 255).astype('u1')).getbbox(); o = o.crop(b); n = Image.new('RGBA', (max(o.size) + 4,) * 2); n.paste(o, ((n.width - o.width) // 2, (n.width - o.height) // 2)); return n

def main(a, b, c):
    a, b, c = (Image.open(f).convert('RGB') for f in (a, b, c)); OUT.mkdir(parents=True, exist_ok=True)
    groupes = []
    def lot(titre, liste, f): g = [(n := libre(q), f(i)) for i, q in enumerate(liste)]; groupes.append((titre, g))
    lot('Modes de jeu et peuples', MODES, lambda i: cadre(a, 55 + 159.9 * (i % 12), (75, 250, 465, 630, 795)[i // 12], 131, 160))
    lot('Pouvoirs', POUVOIRS, lambda i: cadre(b, 81.5 + 235.3 * (i % 8), (121, 451.5, 782.5)[i // 8], 188.5, 160))
    lot('Tactique', TACTIQUE, lambda i: cadre(a, 56 + 106.25 * i, 1005.5, 82, 108))
    lot('Objets, magie et chiffres', OBJETS, lambda i: cadre(c, 34.5 + 97.36 * (i % 20), 35 + 97.5 * (i // 20), 82, 108))
    xs = [413, 492, 569, 647, 726, 805, 884, 961, 1039, 1117, 1203, 1278, 1355, 1434, 1514, 1593]; lot('Signes sans cadre, fond transparent', ['signe-' + s for s in SIGNES], lambda i: signe(b, xs[i], 1082))
    for v in OUT.glob('*.webp'): v.unlink()
    for _, g in groupes:
        for n, im in g: im.save(OUT / f'{n}.webp', quality=80, method=6)
    (ROOT / 'src/client/icones.ts').write_text("// Écrit par tools/icones.py : les noms de la banque d'icônes (public/icones). Index illustré : docs/icones.jpg\nexport type Icone =\n" + '\n'.join("  | '" + "' | '".join(noms[i:i + 8]) + "'" for i in range(0, len(noms), 8)) + ';\n')
    # Index illustré
    N, W, H = 14, 118, 108; f, F = (ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', s) for s in (10, 20)); hh = sum(40 + H * -(-len(g) // N) for _, g in groupes); s = Image.new('RGB', (N * W, hh), (24, 28, 32)); d = ImageDraw.Draw(s); y = 0
    for t, g in groupes:
        d.text((10, y + 9), t, font=F, fill=(230, 190, 110)); y += 40
        for i, (n, im) in enumerate(g):
            X, Y = i % N * W, y + i // N * H; q = im.resize((72, 72), Image.LANCZOS); s.paste(q, (X + 23, Y), q)
            for j, l in enumerate([n] if len(n) < 19 else [n[:18].rsplit('-', 1)[0], n[len(n[:18].rsplit('-', 1)[0]):]]): d.text((X + W / 2, Y + 80 + 11 * j), l, font=f, fill=(225, 220, 205), anchor='mm')
        y += H * -(-len(g) // N)
    s.save(ROOT / 'docs/icones.jpg', quality=82)
    (ROOT / 'docs/icones.md').write_text("# Banque d'icônes\n\nPlanches fournies par ben, découpées par `tools/icones.py`. Chaque icône est un fichier `public/icones/<nom>.webp` (108 à 160 px), chargé seulement quand il s'affiche.\n\nDans le code : `art('longue-vue', 'eclaireur', 44)` (src/client/art.ts, où se trouvent aussi les images des modes, peuples et cartes). Le deuxième argument est l'icône au trait montrée dans le thème spatial, ou si l'image manque. Le nom est vérifié à la compilation. `-v2`, `-v3` : variantes du même dessin.\n\n![Toutes les icônes](icones.jpg)\n\n" + '\n\n'.join(f"## {t}\n\n" + ', '.join(f'`{n}`' for n, _ in g) for t, g in groupes) + '\n')
    p = [v.stat().st_size for v in OUT.glob('*.webp')]; print(len(p), 'icônes', round(sum(p) / 1024), 'Ko, moyenne', round(sum(p) / len(p) / 1024, 1), 'Ko')

if __name__ == '__main__': main(*sys.argv[1:4])
