import geo from './cloitre.geo.json';
import { grande } from './grande';

/** Quatre bastions fermés par des falaises, autour d’un sanctuaire à quatre portes. Carte imaginaire, écrite par tools/cartes/quatre.py : quatre quarts identiques, une base chacun. */
export const cloitre = grande('cloitre', 'Le Mont-Cloître', geo, ['le-mur-du-novice', 'la-tour-de-saint-aubert', 'la-crypte-de-lermite'], [
  ['le-ravin-du-vent', 'le-guet-des-sentinelles', 'le-calvaire-du-sonneur', 'la-tour-du-penitent'],
  ['le-calvaire-de-la-source', 'loratoire-du-penitent', 'la-tour-des-sentinelles', 'le-sentier-au-faucon'],
  ['la-tour-du-sonneur', 'la-terrasse-au-faucon', 'le-sentier-du-penitent', 'la-crypte-du-prieur'],
  ['le-sentier-des-sentinelles', 'le-rocher-du-prieur', 'la-crypte-au-faucon', 'la-grotte-de-labbesse'],
]);
