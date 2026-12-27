import geo from './bretagne.geo.json';
import type { MapDef } from '../types';

// Neutres et bonus de zone sont calibrés par playtests IA (tools/autotune.ts).
// [id, nom, nom spatial, région, neutres]
const T: [string, string, string, string, number][] = [
  ['iroise', 'Iroise', 'Dock Iroise', 'leon', 2],
  ['brest', 'Brest', 'Port Brest', 'leon', 2],
  ['lesneven', 'Côte des Légendes', 'Récif Légende', 'leon', 2],
  ['leon', 'Haut-Léon', 'Léon Prime', 'leon', 2],
  ['crozon', 'Crozon', 'Cap Crozon', 'arree', 2],
  ['arree', "Monts d'Arrée", 'Relais Arrée', 'arree', 5],
  ['carhaix', 'Carhaix', 'Nœud Carhaix', 'arree', 2],
  ['douarnenez', 'Cap Sizun', 'Balise Sizun', 'cornouaille', 2],
  ['quimper', 'Quimper', 'Quimper-3', 'cornouaille', 2],
  ['concarneau', 'Concarneau', 'Forge Konk', 'cornouaille', 2],
  ['morlaix', 'Morlaix', 'Baie Morlaix', 'tregor', 1],
  ['lannion', 'Granit rose', 'Quartz rose', 'tregor', 2],
  ['guingamp', 'Guingamp', 'Guingamp IV', 'tregor', 1],
  ['quimperle', 'Quimperlé', 'Kemper-Lé', 'lorient', 3],
  ['lorient', 'Lorient', 'Arsenal Orient', 'lorient', 2],
  ['faouet', 'Montagnes noires', 'Champ noir', 'lorient', 2],
  ['paimpol', 'Paimpol', 'Spire Paimpol', 'penthievre', 2],
  ['saintbrieuc', 'Saint-Brieuc', 'Dôme Brieuc', 'penthievre', 2],
  ['lamballe', 'Lamballe', 'Lamballe-9', 'penthievre', 2],
  ['rostrenen', 'Rostrenen', 'Rostre', 'rohan', 2],
  ['guerledan', 'Guerlédan', 'Relais Guerlédan', 'rohan', 5],
  ['pontivy', 'Pontivy', 'Pontivy Station', 'rohan', 1],
  ['loudeac', 'Loudéac', 'Loudéac Secteur', 'rohan', 2],
  ['auray', 'Carnac', 'Monolithes', 'vannetais', 2],
  ['vannes', 'Vannes', 'Golfe Vannes', 'vannetais', 2],
  ['locmine', 'Locminé', 'Locminé Delta', 'vannetais', 2],
  ['dinan', 'Dinan', 'Bastide Dinan', 'emeraude', 2],
  ['saintmalo', 'Saint-Malo', 'Citadelle Malo', 'emeraude', 2],
  ['combourg', 'Combourg', 'Combourg-X', 'emeraude', 2],
  ['ploermel', 'Ploërmel', 'Ploërmel II', 'broceliande', 2],
  ['broceliande', 'Brocéliande', 'Relais Brocéliande', 'broceliande', 6],
  ['montfort', 'Montfort', 'Fort Montfort', 'broceliande', 2],
  ['rennes', 'Rennes', 'Rennes Centrale', 'rennes', 2],
  ['fougeres', 'Fougères', 'Avant-poste Fougères', 'rennes', 2],
  ['vitre', 'Vitré', 'Vitré Marche', 'rennes', 3],
  ['muzillac', 'Muzillac', 'Estuaire', 'redon', 2],
  ['redon', 'Redon', 'Écluse Redon', 'redon', 2],
  ['bain', 'Bain', 'Bain Orbital', 'redon', 2],
];
const R: [string, string, string, number][] = [
  ['leon', 'Léon', 'Amas du Léon', 3],
  ['arree', 'Arrée', 'Ceinture d’Arrée', 2],
  ['cornouaille', 'Cornouaille', 'Bras de Cornouaille', 2],
  ['tregor', 'Trégor', 'Nébuleuse du Trégor', 1],
  ['lorient', 'Pays de Lorient', 'Secteur Orient', 3],
  ['penthievre', 'Penthièvre', 'Halo de Penthièvre', 2],
  ['rohan', 'Rohan', 'Cœur de Rohan', 2],
  ['vannetais', 'Vannetais', 'Golfe stellaire', 3],
  ['emeraude', "Côte d'Émeraude", 'Voile d’Émeraude', 2],
  ['broceliande', 'Brocéliande', 'Forêt d’ombre', 1],
  ['rennes', 'Pays de Rennes', 'Marches de l’Est', 2],
  ['redon', 'Pays de Redon', 'Confluence', 3],
];
const HILLS = ['arree', 'guerledan', 'broceliande'];
const S = { no: ['iroise', 'brest'], no2: ['iroise', 'leon'], no3: ['iroise', 'lesneven'], ne2: ['dinan', 'combourg'], so: ['quimper', 'douarnenez'], ne: ['saintmalo', 'combourg'], se: ['vitre', 'rennes'], se2: ['vitre', 'bain'], s: ['auray', 'vannes'], s2: ['auray', 'lorient'] };
const STARTS: Record<number, string[][]> = { 2: [S.no, S.se], 3: [S.no3, S.ne2, S.s], 4: [S.no2, S.so, S.ne, S.se2], 5: [S.no2, S.so, S.ne, S.se, S.s2] };

const idx = new Map(T.map((t, i) => [t[0], i]));
const at = (id: string) => { const i = idx.get(id); if (i === undefined) throw new Error('territoire inconnu : ' + id); return i; };
const byId = new Map(geo.territories.map((g) => [g.id, g]));

export const bretagne: MapDef = {
  id: 'bretagne', name: 'Bretagne', bbox: geo.bbox as number[],
  territories: T.map(([id, name, sci, region, neutral]) => {
    const g = byId.get(id)!;
    return { id, name, sci, region: R.findIndex((r) => r[0] === region), x: g.x, y: g.y, r: g.r, d: g.d, adj: g.adj.map(at), neutral, hill: HILLS.includes(id) };
  }),
  regions: R.map(([id, name, sci, value]) => ({ id, name, sci, value, ...(geo.regions as Record<string, { x: number; y: number; d: string }>)[id], members: T.flatMap((t, i) => (t[3] === id ? [i] : [])) })),
  hills: HILLS.map(at),
  starts: Object.fromEntries(Object.entries(STARTS).map(([n, s]) => [n, s.map((l) => l.map(at))])),
  borders: geo.borders, seaLinks: [[at('crozon'), at('brest')]],
};
