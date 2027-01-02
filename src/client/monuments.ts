import type { MapDef, SiteDef } from '../engine/types';
import { h, modal, plural } from './ui';
import './monuments.css';

/* Les monuments des « Simon's maps » : leur dessin, leur effet et leur fiche. Les dessins voyagent avec la carte. */
const source = (site: SiteDef) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="-1 -1 66 66"><g stroke="#20160a" stroke-width="1.6" stroke-linejoin="round">${site.pic}</g></svg>`)}`;
export const sitePic = (site: SiteDef, size: number) => h('img', { class: 'site-pic', src: source(site), width: size, height: size, alt: '', draggable: 'false' });
/** Le même dessin, prêt pour le canvas. Gardé une fois chargé, pour tous les affichages de la carte. */
const ready = new Map<SiteDef, HTMLCanvasElement | null>();
export function siteSprite(site: SiteDef, then: () => void): HTMLCanvasElement | null {
  const got = ready.get(site); if (got) return got;
  if (got === undefined) ready.set(site, null);
  const img = new Image(); img.onload = () => { if (!ready.get(site)) { const c = document.createElement('canvas'); c.width = c.height = 128; c.getContext('2d')!.drawImage(img, 0, 0, 128, 128); ready.set(site, c); } then(); }; img.src = source(site);
  return null;
}

const dec = (n: number) => String(n).replace('.', ',');
export const KINDS: Record<SiteDef['kind'], string> = { merveille: 'Merveille', forteresse: 'Forteresse', vigie: 'Point de vue' };
/** L'effet en quelques mots. */
export const siteShort = (s: SiteDef) => [s.income && `+${plural(s.income, 'renfort')} par tour`, s.defense && `défense ${dec(s.defense)}`, s.sight && `voit à ${s.sight} régions`].filter(Boolean).join(', ');
/** L'effet en une phrase. */
const siteSays = (s: SiteDef) => [s.income && `Qui la tient reçoit ${plural(s.income, 'renfort')} de plus à chaque tour.`, s.defense && `Chaque défenseur y tue ${dec(s.defense)} attaquant, quel que soit l’occupant.`, s.sight && `Qui la tient voit toutes les régions jusqu’à ${s.sight} de distance.`].filter(Boolean).join(' ');
/** Espaces insécables : ni guillemet ni ponctuation seuls en début de ligne. */
const insec = (s: string) => s.replace(/« /g, '«\u00a0').replace(/ ([»:;!?])/g, '\u00a0$1');
export const siteCard = (s: SiteDef, where: string) => h('div', { class: 'site-card' }, sitePic(s, 112), h('div', { class: 'grow' }, h('p', { class: 'site-kind' }, `${KINDS[s.kind]} · ${where}`), h('p', {}, insec(s.text)), h('p', { class: 'site-does' }, h('b', {}, siteShort(s).replace(/^./, (c) => c.toUpperCase()) + '. '), siteSays(s))));
export const openSite = (map: MapDef, t: number) => { const x = map.territories[t]; modal(x.site!.name, siteCard(x.site!, x.name)); };
/** Le dessin, à toucher pour lire la fiche. */
export const siteBtn = (map: MapDef, t: number, size = 34) => { const s = map.territories[t].site; return s && h('button', { type: 'button', class: 'site-btn', title: s.name, 'aria-label': `${s.name} : lire la fiche`, onclick: () => openSite(map, t) }, sitePic(s, size)); };
/** La liste des monuments d'une carte, rangés par effet. `state` : ce qu'il faut dire à droite de chacun. */
export function siteList(map: MapDef, pick: (t: number) => void, state?: (t: number) => Node) {
  const all = map.territories.flatMap((x, t) => (x.site ? [{ t, s: x.site }] : [])).sort((a, b) => (b.s.income ?? 0) - (a.s.income ?? 0) || a.s.kind.localeCompare(b.s.kind) || a.s.name.localeCompare(b.s.name, 'fr'));
  return h('div', { class: 'zlist site-list' }, all.map(({ t, s }) => h('button', { class: 'zrow', 'data-site': t, onclick: () => pick(t) }, sitePic(s, 30), h('span', { class: 'grow' }, s.name, h('small', {}, siteShort(s))), state?.(t))));
}
