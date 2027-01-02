"""France des monuments : communes réelles (IGN / INSEE, Licence Ouverte) regroupées autour de villes et de lieux à visiter.

python3 tools/cartes/france.py [aperçu.svg]
Les monuments eux-mêmes (bonus, textes, dessins) sont dans src/engine/maps/france.ts.
"""
import json, math, sys
from shapely.geometry import shape
from shapely import affinity, make_valid
from geo import *

# [id, nom de la zone, graines « commune/département », avec « =nom affiché » s'il diffère]
Z = [
    ('flandre', 'Flandre et Artois', 'Lille/59|Dunkerque/59|Arras/62|Boulogne-sur-Mer/62=Boulogne|Valenciennes/59'),
    ('picardie', 'Picardie', 'Amiens/80|Abbeville/80|Laon/02|Beauvais/60|Compiègne/60'),
    ('haute-normandie', 'Haute-Normandie', 'Rouen/76|Dieppe/76|Étretat/76|Évreux/27|Les Andelys/27'),
    ('basse-normandie', 'Basse-Normandie', 'Caen/14|Bayeux/14|Alençon/61|Lisieux/14|Argentan/61'),
    ('cotentin', 'Cotentin', 'Cherbourg-en-Cotentin/50=Cherbourg|Coutances/50|Le Mont-Saint-Michel/50=Mont-Saint-Michel'),
    ('haute-bretagne', 'Haute-Bretagne', 'Rennes/35|Saint-Malo/35|Vannes/56|Nantes/44|Redon/35'),
    ('basse-bretagne', 'Basse-Bretagne', 'Brest/29|Quimper/29|Carnac/56|Saint-Brieuc/22|Carhaix-Plouguer/29=Carhaix'),
    ('ile-de-france', 'Île-de-France', 'Paris/75|Versailles/78|Meaux/77|Fontainebleau/77|Provins/77'),
    ('champagne', 'Champagne', 'Reims/51|Troyes/10|Châlons-en-Champagne/51=Châlons|Chaumont/52|Sedan/08'),
    ('lorraine', 'Lorraine', 'Metz/57|Nancy/54|Verdun/55|Épinal/88|Neufchâteau/88'),
    ('alsace', 'Alsace', 'Strasbourg/67|Colmar/68|Mulhouse/68|Orschwiller/67=Sélestat'),
    ('orleanais', 'Beauce et Orléanais', 'Chartres/28|Orléans/45|Châteaudun/28|Montargis/45'),
    ('val-de-loire', 'Val de Loire', 'Chambord/41|Tours/37|Chinon/37|Chenonceaux/37|Vendôme/41'),
    ('anjou', 'Maine et Anjou', 'Le Mans/72|Laval/53|Angers/49|Saumur/49|Cholet/49'),
    ('berry', 'Berry', 'Bourges/18|Châteauroux/36|Vierzon/18|Sancerre/18'),
    ('bourgogne', 'Bourgogne', 'Dijon/21|Auxerre/89|Vézelay/89|Beaune/21|Cluny/71|Treigny/89=Puisaye'),
    ('bourbonnais', 'Nivernais et Bourbonnais', 'Nevers/58|Moulins/03|Montluçon/03|Vichy/03'),
    ('franche-comte', 'Franche-Comté', 'Besançon/25|Belfort/90|Vesoul/70|Lons-le-Saunier/39'),
    ('poitou', 'Poitou et Vendée', "Poitiers/86|Niort/79|La Roche-sur-Yon/85|Les Sables-d'Olonne/85|Parthenay/79"),
    ('saintonge', 'Saintonge', 'La Rochelle/17|Saintes/17|Angoulême/16|Royan/17'),
    ('limousin', 'Limousin et Marche', 'Limoges/87|Guéret/23|Tulle/19|Aubusson/23'),
    ('perigord', 'Périgord', 'Périgueux/24|Montignac/24|Bergerac/24|Nontron/24'),
    ('bordelais', 'Bordelais', 'Bordeaux/33|Saint-Émilion/33|La Teste-de-Buch/33=Arcachon|Langon/33'),
    ('gascogne', 'Gascogne', 'Mont-de-Marsan/40|Dax/40|Auch/32|Agen/47'),
    ('bearn', 'Pays basque et Béarn', 'Bayonne/64|Pau/64|Saint-Jean-Pied-de-Port/64'),
    ('pyrenees', 'Pyrénées', 'Tarbes/65|Gavarnie-Gèdre/65=Gavarnie|Saint-Gaudens/31|Foix/09'),
    ('toulousain', 'Toulousain', 'Toulouse/31|Albi/81|Montauban/82|Castres/81'),
    ('quercy', 'Quercy et Rouergue', 'Cahors/46|Rocamadour/46|Conques-en-Rouergue/12=Conques|Rodez/12|Millau/12'),
    ('auvergne', 'Auvergne', 'Clermont-Ferrand/63|Aurillac/15|Le Puy-en-Velay/43|Saint-Flour/15|Ambert/63'),
    ('languedoc', 'Languedoc', "Vers-Pont-du-Gard/30=Uzès|Aigues-Mortes/30|Montpellier/34|Béziers/34|Mende/48|Alès/30"),
    ('roussillon', 'Roussillon et Pays cathare', 'Perpignan/66|Prades/66|Carcassonne/11|Narbonne/11'),
    ('lyonnais', 'Lyonnais et Forez', 'Lyon/69|Saint-Étienne/42|Roanne/42|Bourg-en-Bresse/01'),
    ('savoie', 'Savoie', 'Annecy/74|Chambéry/73|Chamonix-Mont-Blanc/74=Chamonix|Saint-Jean-de-Maurienne/73=Maurienne'),
    ('dauphine', 'Dauphiné', 'Grenoble/38|Hauterives/26|Valence/26|Gap/05|Briançon/05'),
    ('provence', 'Provence', 'Avignon/84|Arles/13|Marseille/13|Aix-en-Provence/13|Manosque/04|Digne-les-Bains/04=Digne'),
    ('cote-azur', "Côte d'Azur", 'Nice/06|Toulon/83|Draguignan/83'),
    ('corse', 'Corse', 'Ajaccio/2A|Bastia/2B|Corte/2B|Bonifacio/2A'),
]
SEA = [('nice', 'bastia'), ('toulon', 'ajaccio')]

src = fetch('communes-fr.geojson', 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/communes-version-simplifiee.geojson')
F = [f for f in json.load(open(src))['features'] if f['geometry']]
K = 1400 / 14.4 / math.cos(math.radians(46.5)) # environ 1 400 unités de large
cells = []
for f in F:
    g = shape(f['geometry']); g = g if g.is_valid else make_valid(g)
    cells.append(multi([p for p in polys(affinity.affine_transform(g, [K * math.cos(math.radians(46.5)), 0, 0, -K, 0, 0]))]))
where = {(f['properties']['nom'], f['properties']['code'][:2]): i for i, f in enumerate(F)}
seeds = []
for z, _, l in Z:
    for s in l.split('|'):
        c, _, name = s.partition('='); com, dep = c.rsplit('/', 1); seeds.append(((re.sub(r'^(Le|La|Les) ', '', com), dep), name or com, z)) # le fichier écrit les noms sans article
lost = [c for c, _, _ in seeds if c not in where]
assert not lost, (lost, [k for k in where if any(k[1] == d and n[:5] in k[0] for n, d in lost)])
idx = [where[c] for c, _, _ in seeds]
nb = neighbours(cells)
own = grow(cells, nb, idx, rounds=40)
# Îles et communes isolées : rattachées à la région la plus proche
near = [i for i, o in enumerate(own) if o >= 0]; tree = STRtree([cells[i] for i in near])
for i, o in enumerate(own):
    if o < 0: own[i] = own[near[int(tree.nearest(cells[i]))]]
terr = [(slug(n), n, z) for _, n, z in seeds]
zones = [(z, n, len(l.split('|')) - 1, None) for z, n, l in Z]
per = [[] for _ in seeds]
for i, o in enumerate(own): per[o].append(cells[i])
shapes = [unary_union(p) for p in per]
if __name__ == '__main__':
    out = build('france', terr, zones, shapes, sea=SEA, tol=4, keep=160, touch=8)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
