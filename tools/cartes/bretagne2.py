"""Grande Bretagne : communes réelles (IGN / INSEE, Licence Ouverte) regroupées autour de graines.

python3 tools/cartes/bretagne2.py
"""
import json, sys
from shapely.geometry import shape
from shapely import affinity, make_valid
from geo import *

# [id, nom de la zone, communes graines]
Z = [
    ('bas-leon', 'Bas-Léon', 'Ploudalmézeau|Saint-Renan|Plouguerneau|Lannilis'),
    ('brest', 'Rade de Brest', 'Brest|Conquet|Guipavas|Plabennec|Plougastel-Daoulas'),
    ('legendes', 'Côte des Légendes', 'Lesneven|Plounéour-Brignogan-plages|Plouescat|Ploudaniel'),
    ('elorn', 'Vallée de l’Élorn', 'Landerneau|Landivisiau|Sizun|Daoulas'),
    ('haut-leon', 'Haut-Léon', 'Saint-Pol-de-Léon|Cléder|Taulé|Plouvorn|Saint-Thégonnec Loc-Eguiner'),
    ('crozon', 'Presqu’île de Crozon', 'Crozon|Telgruc-sur-Mer|Landévennec'),
    ('arree', "Monts d'Arrée", 'Huelgoat|Brasparts|Berrien|Botmeur|Scrignac'),
    ('morlaix', 'Pays de Morlaix', 'Morlaix|Plougasnou|Lanmeur|Plourin-lès-Morlaix|Guerlesquin'),
    ('porzay', 'Porzay et Aulne', 'Châteaulin|Plomodiern|Locronan|Pleyben|Briec'),
    ('cap-sizun', 'Cap Sizun', 'Douarnenez|Plogoff|Pont-Croix|Plozévet'),
    ('bigouden', 'Pays bigouden', "Pont-l'Abbé|Penmarch|Plonéour-Lanvern"),
    ('glazik', 'Pays glazik', 'Quimper|Fouesnant|Elliant|Plonéis|Rosporden|Concarneau'),
    ('poher', 'Poher', 'Carhaix-Plouguer|Châteauneuf-du-Faou|Cléden-Poher|Maël-Carhaix|Callac'),
    ('tregor', 'Trégor', 'Lannion|Perros-Guirec|Plestin-les-Grèves|Tréguier|Roche-Derrien'),
    ('argoat', 'Argoat', 'Guingamp|Bégard|Belle-Isle-en-Terre|Bourbriac|Louargat|Plounévez-Moëdec'),
    ('goelo', 'Goëlo', 'Paimpol|Pontrieux|Plouha|Lanvollon|Binic-Étables-sur-Mer'),
    ('saint-brieuc', 'Baie de Saint-Brieuc', "Saint-Brieuc|Châtelaudren|Quintin|Plédran|Hillion|Plœuc-L'Hermitage"),
    ('penthievre', 'Penthièvre', 'Lamballe|Erquy|Pléneuf-Val-André|Moncontour|Matignon|Plancoët'),
    ('fisel', 'Pays fisel', 'Rostrenen|Saint-Nicolas-du-Pélem|Corlay|Glomel|Plouray'),
    ('guerledan', 'Guerlédan', 'Guerlédan|Saint-Mayeux|Uzel|Gouarec|Cléguérec'),
    ('porhoet', 'Porhoët', 'Loudéac|Plémet|Chèze|Merdrignac|Plouguenast|Trinité-Porhoët'),
    ('montagnes-noires', 'Montagnes noires', 'Gourin|Scaër|Faouët|Roudouallec|Guiscriff'),
    ('quimperle', 'Pays de Quimperlé', 'Quimperlé|Pont-Aven|Bannalec|Moëlan-sur-Mer|Arzano'),
    ('lorient', 'Pays de Lorient', 'Lorient|Ploemeur|Hennebont|Port-Louis|Pont-Scorff|Plouay|Groix'),
    ('pontivy', 'Pays de Pontivy', 'Pontivy|Guémené-sur-Scorff|Baud|Bubry|Noyal-Pontivy|Pluméliau'),
    ('auray', 'Côte des mégalithes', 'Auray|Carnac|Belz|Pluvigner|Palais'),
    ('vannes', 'Golfe du Morbihan', 'Vannes|Sarzeau|Theix-Noyalo|Grand-Champ|Elven|Baden'),
    ('locmine', 'Landes de Lanvaux', 'Locminé|Saint-Jean-Brévelay|Rohan|Josselin|Plumelec'),
    ('ploermel', 'Pays de Ploërmel', 'Ploërmel|Mauron|Malestroit|Guer|Sérent|Guilliers'),
    ('vilaine', 'Bouches de la Vilaine', 'Muzillac|Roche-Bernard|Questembert|Damgan|Rochefort-en-Terre'),
    ('dinan', 'Pays de Dinan', 'Dinan|Broons|Caulnes|Jugon-les-Lacs - Commune nouvelle|Évran|Plélan-le-Petit'),
    ('emeraude', 'Côte d’Émeraude', "Saint-Malo|Cancale|Dinard|Beaussais-sur-Mer|Châteauneuf-d'Ille-et-Vilaine"),
    ('dol', 'Pays de Dol', 'Dol-de-Bretagne|Combourg|Pleine-Fougères|Antrain|Bazouges-la-Pérouse|Tinténiac'),
    ('broceliande', 'Brocéliande', 'Paimpont|Montfort-sur-Meu|Plélan-le-Grand|Saint-Méen-le-Grand|Montauban-de-Bretagne|Bécherel'),
    ('rennes', 'Pays de Rennes', "Rennes|Hédé-Bazouges|Saint-Aubin-d'Aubigné|Mordelles|Bruz|Cesson-Sévigné|Liffré"),
    ('fougeres', 'Pays de Fougères', 'Fougères|Louvigné-du-Désert|Saint-Aubin-du-Cormier|Portes du Coglais'),
    ('vitre', 'Marches de Vitré', 'Vitré|Châteaubourg|Argentré-du-Plessis|Guerche-de-Bretagne|Janzé'),
    ('redon', 'Pays de Redon', "Redon|Gacilly|Pipriac|Guichen|Val d'Anast"),
    ('bain', 'Pays de Bain', 'Bain-de-Bretagne|Retiers|Sel-de-Bretagne|Grand-Fougeray'),
]
# Nom affiché quand celui de la commune est trop long ou privé de son article
NOM = {'Conquet': 'Le Conquet',
       'Roche-Bernard': 'La Roche-Bernard',
       'Faouët': 'Le Faouët',
       'Plounéour-Brignogan-plages': 'Brignogan',
       'Jugon-les-Lacs - Commune nouvelle': 'Jugon-les-Lacs', "Val d'Anast": 'Maure',
       'Portes du Coglais': 'Coglais',
       'Binic-Étables-sur-Mer': 'Binic', "Plœuc-L'Hermitage": 'Plœuc',
       'Theix-Noyalo': 'Theix',
       'Beaussais-sur-Mer': 'Ploubalay',
       'Saint-Thégonnec Loc-Eguiner': 'Saint-Thégonnec',
       'Chèze': 'La Chèze',
       'Trinité-Porhoët': 'La Trinité-Porhoët',
       'Guerche-de-Bretagne': 'La Guerche',
       'Gacilly': 'La Gacilly',
       'Sel-de-Bretagne': 'Le Sel',
       'Roche-Derrien': 'La Roche-Derrien',
       'Hédé-Bazouges': 'Hédé', "Châteauneuf-d'Ille-et-Vilaine": 'Châteauneuf',
       'Carhaix-Plouguer': 'Carhaix',
       'Lamballe': 'Lamballe',
       'Palais': 'Belle-Île'}
SEA = [('crozon', 'brest'), ('belle-ile', 'carnac'), ('groix', 'ploemeur'), ('sarzeau', 'baden'), ('lorient', 'port-louis'), ('plougastel-daoulas', 'brest')]

src = fetch('communes-bretagne.geojson', 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/regions/bretagne/communes-bretagne.geojson')
S = 696 # unités par degré : environ 2000 de large
kx = math.cos(math.radians(48.1)) * S
F = json.load(open(src))['features']
cells = [make_valid(affinity.affine_transform(shape(f['geometry']), [kx, 0, 0, -S, 5.2 * kx, 48.95 * S])) for f in F]
cells = [multi(polys(c)) for c in cells]
GROIX = next(i for i, f in enumerate(F) if f['properties']['nom'] == 'Groix')
cells[GROIX] = affinity.scale(cells[GROIX], 1.8, 1.8) # agrandie, sinon intouchable au doigt
nom = {f['properties']['nom']: i for i, f in enumerate(F)}
seeds = [(c, z) for z, _, l in Z for c in l.split('|')]
idx = [nom[c] for c, _ in seeds]
nb = neighbours(cells)
own = grow(cells, nb, idx)
# Petites îles : rattachées à la région la plus proche
for i, o in enumerate(own):
    if o < 0: own[i] = min((cells[i].distance(cells[j]), own[j]) for j in range(len(cells)) if own[j] >= 0 and nb[j])[1]
terr = [(slug(NOM.get(c, c)), NOM.get(c, c), z) for c, z in seeds]
# Bonus : une armée de moins que de régions, comme les zones moyennes du Japon de war.app
zones = [(z, n, len(l.split('|')) - 1, None) for z, n, l in Z]
shapes = [unary_union([cells[i] for i in range(len(cells)) if own[i] == k]) for k in range(len(seeds))]
if __name__ == '__main__':
    out = build('bretagne2', terr, zones, shapes, sea=SEA, tol=4, keep=160, touch=8)
    if len(sys.argv) > 1: preview(out, sys.argv[1])
