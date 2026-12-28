// Races à l'essai, pour la simulation seulement : elles ne sont enregistrées que par les outils, jamais par le jeu.
import { FACTIONS, type FactionDef, type FactionId } from '../src/engine/engine';
export const RACES: Record<string, FactionDef> = {
  // Quatre premières races
  voiles: { name: 'Voilés', desc: 'Effectifs cachés.', hidden: true },
  nuee: { name: 'Nuée', desc: '+1 par conquête du tour précédent, pas de bonus de zone, défense divisée par 2.', perGain: 1, noZones: true, defense: 0.35 },
  aeriens: { name: 'Aériens', desc: 'Transferts à travers ses régions, une armée reste partout.', flying: true, guard: true },
  nains: { name: 'Nains', desc: 'Défense 0,8 si la région n’a pas bougé, attaque 0,5.', steady: 0.8, attack: 0.5 },
  // Variantes de réglage
  ...Object.fromEntries([1.5, 2, 2.5, 3, 4].map((x) => ['nuee' + x, { name: `Nuée +${x}`, desc: '', perGain: x, noZones: true, defense: 0.35 }])),
  ...Object.fromEntries([1.5, 2, 3].map((x) => ['nueed' + x, { name: `Nuée +${x}, défense normale`, desc: '', perGain: x, noZones: true }])),
  aeriens1: { name: 'Aériens +1', desc: '', flying: true, guard: true, income: 1 }, aeriens2: { name: 'Aériens +2', desc: '', flying: true, guard: true, income: 2 }, aeriens3: { name: 'Aériens +3', desc: '', flying: true, guard: true, income: 3 },
  // La Traque : bonus contre les neutres et les creeps, malus contre les joueurs (w = attaque contre les neutres, d = défense des neutres, a = attaque contre les joueurs, g = sa défense)
  ...Object.fromEntries(([[0.8, 0.7, 0.6, 0.7], [0.8, 0.7, 0.5, 0.7], [1, 0.7, 0.5, 0.7], [0.8, 0.7, 0.5, 0.6], [0.8, 0.2, 0.6, 0.7], [0.8, 0.2, 0.5, 0.7], [0.8, 0.2, 0.5, 0.6], [0.8, 0.2, 0.4, 0.7], [0.8, 0.2, 0.5, 0.5], [0.6, 0.2, 0.5, 0.7]] as const).map(([w, d, a, g]) => [`traque_w${w}_d${d}_a${a}_g${g}`, { name: 'Traque', desc: '', wild: w, wildDefense: d, attack: a, defense: g }])),
  // Réglages des douze peuples du 2026-12-28. Le nom dit ce qui change par rapport au premier jet.
  corbeaux_2: { name: '', desc: '', feast: 2 }, corbeaux_1: { name: '', desc: '', feast: 1 },
  volatils_1: { name: '', desc: '', blast: 1 }, volatils_2_m1: { name: '', desc: '', blast: 2, income: -1 },
  hydre_m1: { name: '', desc: '', regrow: 1, income: -1 }, hydre_m2: { name: '', desc: '', regrow: 1, income: -2 }, hydre_d6: { name: '', desc: '', regrow: 1, defense: 0.6 }, hydre_d5: { name: '', desc: '', regrow: 1, defense: 0.5 },
  hydre1: { name: '', desc: '', regrow: 1, heads: 1 }, hydre1_m1: { name: '', desc: '', regrow: 1, heads: 1, income: -1 }, hydre2: { name: '', desc: '', regrow: 1, heads: 2 }, hydre2_m1: { name: '', desc: '', regrow: 1, heads: 2, income: -1 }, hydre1x2: { name: '', desc: '', regrow: 2, heads: 1 },
  volatils_1_d5: { name: '', desc: '', blast: 1, defense: 0.5 }, volatils_2_d5: { name: '', desc: '', blast: 2, defense: 0.5 }, volatils_1_d4: { name: '', desc: '', blast: 1, defense: 0.4 }, volatils_2_m3: { name: '', desc: '', blast: 2, income: -3 },
  volatils_1_m1: { name: '', desc: '', blast: 1, income: -1 }, volatils_2_m2: { name: '', desc: '', blast: 2, income: -2 },
  maudits_2: { name: '', desc: '', curse: 2 }, maudits_d6: { name: '', desc: '', curse: 1, defense: 0.6 }, maudits_d5: { name: '', desc: '', curse: 1, defense: 0.5 }, maudits_d7: { name: '', desc: '', curse: 1 }, maudits_m1: { name: '', desc: '', curse: 1, income: -1 }, maudits_m2: { name: '', desc: '', curse: 1, income: -2 },
  parasites_3: { name: '', desc: '', leech: 0.34 }, parasites_4: { name: '', desc: '', leech: 0.25 }, parasites_m1: { name: '', desc: '', leech: 0.5, income: -1 },
  fangeux_m1: { name: '', desc: '', mire: true, income: -1 }, fangeux_m2: { name: '', desc: '', mire: true, income: -2 },
  ...Object.fromEntries([8, 16, 40].map((n) => ['phenix_' + n, { name: '', desc: '', rebirth: n }])),
  // Réglages des quatorze peuples suivants.
  ...Object.fromEntries([5, 6, 7, 10].map((n) => ['druides_' + n, { name: '', desc: '', grove: n }])),
  ...Object.fromEntries(([[3, 9], [4, 9], [4, 10], [5, 8]] as const).map(([a, b]) => [`gobelins_${a}_${b}`, { name: '', desc: '', dice: [a / 10, b / 10] }])),
  ...Object.fromEntries([6, 5, 4].map((d) => ['araignees_d' + d, { name: '', desc: '', web: true, defense: d / 10 }])),
  trolls_2: { name: '', desc: '', mend: 0.5 }, trolls_4: { name: '', desc: '', mend: 0.25 }, trolls_1: { name: '', desc: '', mend: 1 },
  rancuniers_1: { name: '', desc: '', grudge: 1 }, rancuniers_m1: { name: '', desc: '', grudge: 1, income: -1 }, rancuniers_d6: { name: '', desc: '', grudge: 1, defense: 0.6 }, rancuniers_d5: { name: '', desc: '', grudge: 1, defense: 0.5 },
  // Témoins : leur force réelle est connue d'avance par construction.
  t_m2: { name: 'Témoin −2', desc: '', income: -2 }, t_m1: { name: 'Témoin −1', desc: '', income: -1 },
  t_p1: { name: 'Témoin +1', desc: '', income: 1 }, t_p2: { name: 'Témoin +2', desc: '', income: 2 },
  t_double: { name: 'Double ordre sans malus', desc: '', twice: true },
  t_vol: { name: 'Vol sans malus', desc: '', flying: true },
  t_att: { name: 'Attaque 0,7', desc: '', attack: 0.7 }, t_attm: { name: 'Attaque 0,5', desc: '', attack: 0.5 },
  t_def: { name: 'Défense 0,8', desc: '', defense: 0.8 }, t_defm: { name: 'Défense 0,35', desc: '', defense: 0.35 },
  t_garde: { name: 'Garde obligatoire', desc: '', guard: true }, t_zones: { name: 'Sans zones', desc: '', noZones: true },
};
export function registerRaces(extra: Record<string, FactionDef> = {}) { Object.assign(FACTIONS, RACES, extra); }
export const race = (id: string) => id as FactionId;
