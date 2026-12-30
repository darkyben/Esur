import type { CardType, FactionId, Settings } from '../engine/engine';
import type { Icone } from './icones';
import { h, icon } from './ui';

/** Icône de la banque (voir docs/icones.md). Le thème spatial, ou une image absente, montre l'icône au trait à la place.
 *  L'image n'est demandée au serveur que lorsqu'elle s'affiche, sauf avec `now` : elle est alors dessinée avec la page. */
export function art(name: Icone, line: string, size = 44, cls = '', now = false): HTMLElement {
  const img = h('img', { loading: now ? 'eager' : 'lazy', decoding: now ? 'sync' : 'async', alt: '', width: size, height: size, onerror: () => { img.remove(); el.classList.remove('art'); } });
  img.src = `/icones/${name}.webp`; // après « loading », sinon le navigateur charge tout de suite
  const el = h('b', { class: 'cardic art ' + cls, 'aria-hidden': 'true', style: { '--art': size + 'px' } }, img, icon(line, Math.round(size * .55)));
  return el;
}

export const CARD_ART: Record<CardType, Icone> = { renfort: 'plus-5', echange: 'cycle', bombe: 'bombe', eclaireur: 'longue-vue', rempart: 'mur', leurre: 'masque', pacte: 'provocation',
  quitte: 'piece', placement: 'corne-abondance', assurance: 'bouclier-or-v2', embuscade: 'main-ombre', patate: 'feu-de-camp-v2', retard: 'horloge', tresor: 'carte-ancienne', colons: 'charrette', appel: 'corne' };
export const cardArt = (t: CardType, size?: number) => art(CARD_ART[t], t, size);

export const MODE_ART: Record<Settings['mode'], [Icone, string]> = { conquete: ['banniere-rouge', 'ordre'], collines: ['colline-couronne', 'hill'], mission: ['parchemin-scelle', 'cible'] };
export const modeArt = (m: Settings['mode'], size?: number) => art(...MODE_ART[m], size);

/** Pour chaque peuple : son emblème, l'image de son pouvoir, son icône au trait. Un peuple absent d'ici reçoit l'étoile. */
const FOLK_ART: Partial<Record<FactionId, [Icone, Icone, string]>> = {
  voile: ['dissimulation', 'oeil-cache', 'eclaireur'],
  horde: ['orc', 'haches-croisees', 'ordre'],
  bastion: ['fort-bouclier', 'bouclier-a-pointes', 'rempart'],
  moisson: ['epis', 'plus-1', 'renfort'],
  traque: ['patte', 'piege', 'chest'],
  corbeaux: ['aigle-v2', 'murmure', 'log'],
  regicides: ['main-squelette', 'dague-sanglante', 'ordre'],
  ermites: ['lanterne', 'plus-3', 'user'],
  changelins: ['illusion', 'masque', 'eclaireur'],
  phenix: ['embleme-aigle', 'flamme', 'up'],
  berserkers: ['casque-cornu', 'hache-de-guerre', 'ordre'],
  volatils: ['campagne-en-feu', 'bombe', 'bombe'],
  hydre: ['serpent', 'chevrons-haut-triple', 'renfort'],
  maudits: ['malediction', 'crane', 'hourglass'],
  parasites: ['sangsue', 'bourse', 'user'],
  marchands: ['balance', 'coffre', 'chest'],
  fangeux: ['pieuvre', 'poison', 'zones'],
  rancuniers: ['poing-leve', 'coeur-brise', 'renfort'],
  moines: ['benediction', 'plus-2', 'user'],
  pillards: ['lames-en-feu', 'bourse-v2', 'chest'],
  ogres: ['chair', 'os-croises', 'renfort'],
  gnomes: ['engrenage-cle', 'plus-5', 'renfort'],
  druides: ['arbre', 'racines', 'zones'],
  gobelins: ['gobelin', 'fer-a-cheval-v2', 'ordre'],
  elfes: ['feuillage', 'fleche-ailee', 'ordre'],
  trolls: ['masse-a-pointes', 'retraite', 'rempart'],
  araignees: ['toile-araignee', 'cadenas-de-fer', 'hourglass'],
  paladins: ['ecu-epees', 'bouclier-etoile', 'rempart'],
  spectres: ['esprit-bleu', 'oeil-violet', 'eclaireur'],
  assassins: ['embuscade', 'dague-ombre', 'ordre'],
  pestiferes: ['poison', 'potion', 'zones'],
  espions: ['espionnage', 'longue-vue', 'eclaireur'],
  illusionnistes: ['boule-de-cristal', 'brume', 'eclaireur'],
  champion: ['lion', 'epee-de-feu', 'ordre'],
  duellistes: ['duel-gantelets', 'epees-croisees', 'ordre'],
  elfesnoirs: ['ronces', 'cercle-epines', 'rempart'],
  geants: ['etoile-de-glace', 'montagne-runes', 'rempart'],
  vautours: ['tete-aigle', 'griffes', 'zones'],
  fees: ['oiseau-etoile', 'couronne', 'hill'],
  precheurs: ['aureole', 'grimoire-sceptre', 'zones'],
  squelettes: ['crane-en-feu', 'os-croises', 'hourglass'],
  pandas: ['ours', 'sablier', 'hourglass'],
  pelerins: ['traces-de-pas', 'boussole', 'renfort'],
};
const folk = (f: FactionId) => FOLK_ART[f] ?? (['etoile', 'etoile-eclat', 'hill'] as const);
export const folkArt = (f: FactionId, size?: number) => art(folk(f)[0], folk(f)[2], size);
/** Adresse de l'emblème, pour le dessiner dans une image. */
export const folkIcon = (f: FactionId) => `/icones/${folk(f)[0]}.webp`;
export const powerArt = (f: FactionId, size = 34) => art(folk(f)[1], folk(f)[2], size, 'power');
