import geo from './gues.geo.json';
import { grande } from './grande';

/** Prairies coupées par quatre rivières passées à gué, autour d’une île. Carte imaginaire, écrite par tools/cartes/quatre.py : quatre quarts identiques, une base chacun. */
export const gues = grande('gues', 'Les Quatre Gués', geo, ['le-verger-aux-alouettes', 'le-clos-aux-grillons', 'la-ferme-aux-grillons'], [
  ['la-mare-du-tisserand', 'le-champ-au-blaireau', 'le-pre-aux-alouettes', 'le-clos-de-la-veuve'],
  ['le-clos-du-tisserand', 'la-ferme-au-blaireau', 'le-bosquet-aux-alouettes', 'le-champ-de-la-veuve'],
  ['le-champ-du-tisserand', 'le-pre-au-blaireau', 'la-haie-aux-alouettes', 'la-ferme-de-la-veuve'],
  ['la-ferme-du-tisserand', 'le-bosquet-au-blaireau', 'la-prairie-aux-alouettes', 'le-pre-de-la-veuve'],
]);
