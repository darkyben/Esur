import { MAPS } from '../engine/engine';
import { SHAPES, type Shape } from './silhouettes';
import { s } from './ui';

/* Les cartes complètes (contours de chaque région, voisinages) sont lourdes : chacune arrive quand on s'en sert.
   Les noms et les petites silhouettes sont toujours là. Toute page qui lit MAPS attend d'abord needMap. */
const LOAD: Record<string, () => Promise<unknown>> = {
  bretagne: async () => { MAPS.bretagne = (await import('../engine/maps/bretagne')).bretagne; },
  bretagne2: async () => { MAPS.bretagne2 = (await import('../engine/maps/bretagne2')).bretagne2; },
  japon: async () => { MAPS.japon = (await import('../engine/maps/japon')).japon; },
  taiwan: async () => { MAPS.taiwan = (await import('../engine/maps/taiwan')).taiwan; },
  tremac: async () => { MAPS.tremac = (await import('../engine/maps/tremac')).tremac; },
  gues: async () => { MAPS.gues = (await import('../engine/maps/gues')).gues; },
  cloitre: async () => { MAPS.cloitre = (await import('../engine/maps/cloitre')).cloitre; },
  miniworld: async () => { MAPS.miniworld = (await import('../engine/maps/miniworld')).miniworld; },
  kelt: async () => { MAPS.kelt = (await import('../engine/maps/kelt')).kelt; },
  france: async () => { MAPS.france = (await import('../engine/maps/france')).france; },
  australie: async () => { MAPS.australie = (await import('../engine/maps/australie')).australie; },
  royaume: async () => { MAPS.royaume = (await import('../engine/maps/royaume')).royaume; },
  paris: async () => { MAPS.paris = (await import('../engine/maps/paris')).paris; },
  loire: async () => { MAPS.loire = (await import('../engine/maps/loire')).loire; },
};
/** Attend que cette carte soit dans MAPS. */
export async function needMap(id: string): Promise<void> {
  if (MAPS[id]) return; if (!LOAD[id]) throw new Error('Carte inconnue.');
  try { await LOAD[id](); } catch { throw new Error('La carte ne s’est pas chargée. Vérifie ta connexion, ou recharge la page.'); }
}
/** Plusieurs cartes, sans exiger qu'elles arrivent toutes. */
export const tryMaps = (ids: Iterable<string>) => Promise.all([...new Set(ids)].map((id) => needMap(id).catch(() => {})));
/** Prend de l'avance quand la page n'a plus rien à faire : la partie s'ouvrira sans attendre. */
export const warmMaps = (ids: string[]) => { setTimeout(() => void tryMaps(ids), 600); };

export const shapeOf = (id: string | undefined): Shape | undefined => (id === undefined ? undefined : SHAPES[id]);
export const mapName = (id: string, unknown = id) => SHAPES[id]?.name ?? unknown;
/** La silhouette, une forme par zone. `cls` donne la classe de chaque zone. */
export const drawShape = (m: Shape, cls?: (zone: number) => string, attrs: Record<string, string> = {}) => s('svg', { viewBox: `0 0 ${m.size.join(' ')}`, ...attrs }, ...(cls ? m.zones.map((d, i) => s('path', { d, class: cls(i) })) : [s('path', { d: m.zones.join('') })]));
