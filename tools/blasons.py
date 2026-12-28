"""Blasons des joueurs : découpe les écus des quatre planches de ben.

Usage : python3 tools/blasons.py couleurs.jpeg nous.jpeg legendes.jpeg petits.jpeg   (numpy et Pillow, images de 2688 x 1512)
Écrit public/blasons/*.webp et la liste des blasons (src/engine/blasons.ts).

`n-…` : les vingt écus faits pour ben et ses amis. `c-…` : les classiques. `v-…` : les planches à thèmes.
"""
import sys
from pathlib import Path
import numpy as np
from concurrent.futures import ThreadPoolExecutor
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
# Onglets du choix. Pour chaque thème : la rangée de la planche « légendes » (huit écus), puis des cases de la planche « petits »,
# numérotées comme COULEURS. Les doublons, les simples changements de teinte et les dessins illisibles sont laissés de côté.
THEMES = {
    'Légendes': ("""anneau Anneau de feu|epee-enclume Épée et enclume|dragon-tour Dragon sur la tour|baton-grimoire Bâton et grimoire|chapeau-etoile Chapeau étoilé|arbre-dore Arbre doré|oeil-tour Tour à l’œil de feu|fer-aile Fer ailé""",
        """96 anneau-couronne Anneau couronné|97 volcan Volcan|98 epee-rocher Épée dans le rocher|99 dragon-or Dragon d’or|100 chapeau Chapeau de sorcier|106 chene-vert Grand chêne|124 arbre-nu Arbre nu|109 porte-ronde Porte ronde|113 porte-verte Porte de bois|110 oeil-racines Œil des racines|293 tour-echecs Tour d’échecs|298 chateau-argent Château d’argent"""),
    'Peuples': ("""nain Nain|orc Orc|arc-elfe Arc elfique|maison-ronde Maison sous la colline|roi-squelette Roi squelette|dragon-feu Dragon cracheur de feu|loup-garou Loup-garou|gnome Rouages gnomes""",
        """123 esprit-bois Esprit des bois|162 guerrier-masque Guerrier masqué|165 golem Golem de pierre|166 geant-glace Géant de glace|167 fantome Fantôme|131 crane-guerre Crâne de guerre|122 crane-tentacules Crâne à tentacules"""),
    'Espace et jeux': ("""vaisseau Vaisseau|lame-lumiere Lame de lumière|chasseur Casque de chasseur|planete-chateau Château et planète|triangle-aile Triangle ailé|rouage-damier Rouage et damier|envahisseur Envahisseur|cube-runes Cube runique""",
        """168 fusee Fusée|73 navette Navette|170 saturne Saturne|171 etoile-filante Étoile filante|185 comete Comète|172 constellation Constellation|186 galaxie Galaxie|210 galaxie-violette Galaxie violette|211 trou-noir Trou noir|178 astronaute Astronaute|180 sabre-bleu Sabre bleu|181 sabre-rouge Sabre rouge|199 robot Robot|200 pilote Pilote|201 droide Droïde|204 portail Portail|58 envahisseur-vert Envahisseur vert|48 bestiole Bestiole rose|62 champignon Champignon|66 manette Manette|74 coeur Cœur|75 vies Vies|64 emeraude Émeraude|63 piece Pièce d’or|76 etoile-souriante Étoile aux grands yeux|61 etoile-or Étoile d’or|80 fleche-haut Flèche verte|93 exclamation Point d’exclamation|94 question Point d’interrogation"""),
    'Bagarre': ("""poing-tour Poing de fer|gourdins Gourdins|heaume Heaume percé|crane-epees Crâne et épées|fleau Masse et fléau|banniere-poing Bannière au poing|epees-feu Choc des épées|chope-haches Chope et haches""",
        """108 marteau Marteau|218 masse Masse|219 boule-pointes Boule à pointes|220 masse-chaine Masse à chaîne|226 epee-longue Épée longue|90 lame-courte Lame courte|225 dague Dague|209 epee-eclat Épée éclatante|251 lance Lance|232 fleches Flèches croisées|134 double-hache Double hache d’or|125 hache-bois Hache de bûcheron|216 gant Gant de fer|239 poing-acier Poing d’acier|257 poing-leve Poing levé|242 casque-pointes Casque à pointes|92 bouclier Bouclier|255 banniere Bannière"""),
    'Créatures': ("""oeil-monstre Œil monstrueux|kraken Kraken|griffon-epee Griffon à l’épée|cerbere Cerbère|phenix Phénix|cube-gelee Cube de gelée|homme-fer Automate|minotaure Minotaure""",
        """144 phenix-or Phénix d’or|146 poulpe Poulpe|151 pegase Pégase|152 licorne-blanche Licorne blanche|156 dragon-face Dragon de face|158 tete-lion Tête de lion|133 gargouille Gargouille|136 demon-aile Démon ailé|161 demon-argent Démon d’argent|164 demon-cornu Démon cornu|155 crane-aile Crâne ailé|82 crane Crâne|141 crane-os Crâne et os|137 pleine-lune Pleine lune"""),
    'Objets': ("""tresor Coffre au trésor|sac Sac sans fond|de-vingt Dé à vingt faces|sablier Sablier|potion Potion|montre Montre à gousset|couronne-sceptres Couronne et sceptres|cles Clés et serrure""",
        """7 coffre Coffre|9 bourse Bourse|2 de Dé|296 de-or Dé d’or|0 de-rouge Dé rouge|10 potion-rouge Potion rouge|16 parchemin Parchemin|15 rouleau Rouleau|3 livre-ouvert Livre ouvert|30 livre Livre|20 grimoire Grimoire|17 cle-bleue Clé bleue|37 cle-or Clé d’or|39 cadenas Cadenas|5 porte Porte ferrée|21 torche Torche|46 feu-camp Feu de camp|47 rondins Rondins|23 crosse Crosse|177 rose-vents Rose des vents|183 engrenage Engrenage"""),
    'Magie': ("""tornade Tornade de feu|flocon Flocon|foudre-enclume Foudre et enclume|vortex Vortex|eclipse Éclipse|etoile-runes Étoile runique|poison Poison|labyrinthe Labyrinthe""",
        """13 boule-cristal Boule de cristal|18 amulette Amulette|1 medaillon Médaillon|19 baton-etoile Bâton étoilé|102 baguette Baguette magique|104 sceptre Sceptre|103 flamme-violette Flamme violette|32 de-glace Dé de glace|8 cube-vert Cube vert|189 cristal-violet Cristal violet|215 cristal-bleu Cristal bleu|212 etoile-glace Étoile de glace|213 orbe Orbe de foudre|207 relique Relique|208 coeur-mecanique Cœur mécanique|173 croissant-or Croissant d’or"""),
    'Compagnons': ("""pingouin-epee Pingouin à l’épée|poussin-guerrier Poussin guerrier|piano Piano|triskell Triskell et hermine|raton-cornu Raton cornu|chat-pirate Chat pirate|carte-tresor Carte au trésor|chopes Chopes""",
        """264 pingouin-couronne Pingouin couronné|265 pingouin-rond Pingouin tout rond|266 poussin-couronne Poussin couronné|290 poussin-profil Poussin de profil|267 clavier Clavier|268 notes Notes|269 harpe Harpe|270 luth Luth|287 banjo Banjo|272 hermines Hermines|274 raton Raton laveur|276 renard Renard|278 hibou Hibou|280 corbeau Corbeau|282 grenouille Grenouille reine|283 grenouille-profil Grenouille de profil|286 escargot Escargot|294 canard Canard|295 cygne Cygne|262 chope Chope|261 corne Corne à boire|306 bretzel Bretzel|308 fromage Fromage|309 poulet Poulet rôti|310 carte Vieille carte"""),
}
# Ces dessins vont avec les vingt écus de ben et ses amis.
AMIS = 'pingouin-epee poussin-guerrier piano triskell pingouin-couronne pingouin-rond poussin-couronne poussin-profil clavier notes hermines'.split()
# Écus de la planche « légendes » dont le dessin dépasse du cadre : nain, orc, roi squelette, heaume, crâne et épées, bannière, épées, chope, kraken, cube.
DEBORDE = {8, 9, 12, 26, 27, 29, 30, 31, 33, 37}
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
        # Vers la pointe, l'écu ne peut que rétrécir : on ignore les vis de la case et le trait qui sépare deux rangées.
        if y > H * .7:
            k = k[plein[y - 1, k]]
            if len(k) < 2 or k[-1] - k[0] + 1 >= plein[y - 1].sum() and plein[y - 1].sum() < 20: break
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


def legendes(im):
    """La planche à thèmes : 8 rangées de 8 écus, dont certains dessins dépassent du cadre et ne doivent pas être coupés."""
    L, T = 214, 186; E = 1.344; e = [np.asarray(im.crop((x := round((502.8 + 199.7 * c) * E) - L // 2, y := round((70 + 140.55 * r) * E) - T // 2, x + L, y + T))).astype(float) for r in range(8) for c in range(8)]
    ecart = [np.abs(v - np.median(np.concatenate([v[20:-20, :10], v[20:-20, -10:]]).reshape(-1, 3), 0)).max(2) for v in e]
    d = np.median(ecart, 0); d = (d + d[:, ::-1]) / 2; dedans = d > 40; plein = np.zeros_like(dedans)
    for y in range(T):
        k = np.flatnonzero(dedans[y, 18:-18]) + 18
        if len(k) > 3: plein[y, k[0]:k[-1] + 1] = True
    ys, xs = np.flatnonzero(plein.any(1)), np.flatnonzero(plein.any(0)); print('écu', xs[0], xs[-1], ys[0], ys[-1])
    F = lambda m, f: np.asarray(Image.fromarray((m * 255).astype('u1')).filter(f)) > 127
    base = F(plein, ImageFilter.MinFilter(3)); K = 138 / (134 * E)
    for n, (v, q) in enumerate(zip(e, ecart)):
        m = base
        if n in DEBORDE:
            # Ce qui dépasse : les morceaux assez épais hors du cadre, puis leurs pointes fines, sans la poussière du fond.
            vif = q > (26 if n == 12 else 40); gros = F(F(vif & ~base, ImageFilter.MinFilter(5)), ImageFilter.MaxFilter(5)) & vif
            for _ in range(8): gros = F(gros, ImageFilter.MaxFilter(3)) & vif & ~base
            m = base | F(F(base | gros, ImageFilter.MaxFilter(3)), ImageFilter.MinFilter(3))
        al = np.asarray(Image.fromarray((m * 255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)))
        o = Image.fromarray(np.dstack([v, al]).astype('u1')); o = o.resize((round(L * K), round(T * K)), Image.LANCZOS); n = Image.new('RGBA', (138, 165)); n.paste(o, ((138 - o.width) // 2, (165 - o.height) // 2)); yield n


def main(couleurs, amis, grands, petits):
    c, p = (Image.open(f).convert('RGB') for f in (couleurs, petits)); OUT.mkdir(parents=True, exist_ok=True)
    for v in OUT.glob('*.webp'): v.unlink()
    pool, jobs = ThreadPoolExecutor(), []; noms, themes = {}, {'Entre nous': [], 'Classiques': []}
    def ecrire(theme, nom, titre, im):
        assert nom not in noms, nom
        jobs.append(pool.submit(im.save, OUT / f'{nom}.webp', quality=86, method=6)); noms[nom] = titre; themes.setdefault('Entre nous' if nom[2:] in AMIS and nom[0] == 'v' else theme, []).append(nom)
    def petit(im, bord, n): return Image.fromarray(np.dstack([case(im, n, 13, 80), bord]).astype('u1'))
    bords = [np.asarray(gabarit(x, 13, 80).filter(ImageFilter.GaussianBlur(.7))) for x in (c, p)]
    for x, im in zip(NOUS.replace('\n', '|').split('|'), nous(Image.open(amis).convert('RGB'))): ecrire('Entre nous', 'n-' + x.split(' ', 1)[0], x.split(' ', 1)[1], im)
    for n, nom, titre in liste(COULEURS): ecrire('Classiques', 'c-' + nom, titre, petit(c, bords[0], n))
    g = legendes(Image.open(grands).convert('RGB'))
    for t, (a, b) in THEMES.items():
        for x in a.split('|'): ecrire(t, 'v-' + x.split(' ', 1)[0], x.split(' ', 1)[1], next(g))
        for n, nom, titre in liste(b): ecrire(t, 'v-' + nom, titre, petit(p, bords[1], n))
    for j in jobs: j.result()
    (ROOT / 'src/engine/blasons.ts').write_text("// Écrit par tools/blasons.py : les blasons proposés aux joueurs (public/blasons).\n/** Identifiant et nom. `n-…` : faits pour ben et ses amis. `c-…` : classiques. `v-…` : planches à thèmes. */\nexport const CRESTS: Record<string, string> = {\n" + ''.join(f"  '{a}': '{b}',\n" for a, b in noms.items()) + '};\n/** Les onglets du choix, dans l’ordre. */\nexport const CREST_THEMES: [string, string[]][] = [\n' + ''.join(f"  ['{t}', '{' '.join(l)}'.split(' ')],\n" for t, l in themes.items()) + '];\n')
    q = [v.stat().st_size for v in OUT.glob('*.webp')]; print({t: len(l) for t, l in themes.items()}); print(len(q), 'blasons', round(sum(q) / 1024), 'Ko, moyenne', round(sum(q) / len(q) / 1024, 1), 'Ko')


if __name__ == '__main__': main(*sys.argv[1:5])
