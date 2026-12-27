export const SEEDS = [
  ['iroise', 'Ploudalmézeau', 'leon'], ['brest', 'Guipavas', 'leon', 0.85], ['lesneven', 'Lesneven', 'leon'], ['leon', 'Saint-Pol-de-Léon', 'leon'],
  ['crozon', 'Châteaulin', 'arree'], ['arree', 'Huelgoat', 'arree'], ['carhaix', 'Carhaix-Plouguer', 'arree'],
  ['douarnenez', 'Douarnenez', 'cornouaille'], ['quimper', 'Quimper', 'cornouaille'], ['concarneau', 'Concarneau', 'cornouaille'],
  ['morlaix', 'Morlaix', 'tregor'], ['lannion', 'Lannion', 'tregor'], ['guingamp', 'Guingamp', 'tregor'],
  ['quimperle', 'Quimperlé', 'lorient'], ['lorient', 'Hennebont', 'lorient'], ['faouet', 'Gourin', 'lorient'],
  ['paimpol', 'Paimpol', 'penthievre'], ['saintbrieuc', 'Saint-Brieuc', 'penthievre'], ['lamballe', 'Lamballe', 'penthievre'],
  ['rostrenen', 'Rostrenen', 'rohan'], ['guerledan', 'Saint-Caradec', 'rohan'], ['pontivy', 'Pontivy', 'rohan'], ['loudeac', 'Loudéac', 'rohan'],
  ['auray', 'Auray', 'vannetais'], ['vannes', 'Vannes', 'vannetais'], ['locmine', 'Locminé', 'vannetais'],
  ['dinan', 'Dinan', 'emeraude'], ['saintmalo', 'Saint-Malo', 'emeraude'], ['combourg', 'Combourg', 'emeraude'],
  ['ploermel', 'Ploërmel', 'broceliande'], ['broceliande', 'Paimpont', 'broceliande'], ['montfort', 'Montauban-de-Bretagne', 'broceliande'],
  ['rennes', 'Rennes', 'rennes'], ['fougeres', 'Fougères', 'rennes'], ['vitre', 'Vitré', 'rennes'],
  ['muzillac', 'Muzillac', 'redon'], ['redon', 'Redon', 'redon'], ['bain', 'Bain-de-Bretagne', 'redon'],
].map(([id, commune, region, size]) => ({ id, commune, region, size }));
export const SEA_LINKS = [['crozon', 'brest']];
