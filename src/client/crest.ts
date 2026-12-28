import { CRESTS } from '../engine/blasons';
import { COLORS, crestOf, type ColorId, type Look } from '../engine/look';
import { h, store } from './ui';

type Bearer = Look & { name: string };
const src = (id: string) => `/blasons/${id}.webp`;
/**
 * Le blason d'un joueur. Un écu `t-…` est peint à sa couleur ; un écu déjà coloré porte une pastille de cette couleur, pour rester repérable sur la carte.
 * La couleur est celle de l'élément parent (`.p0` à `.p4`), ou la préférée du joueur avec `own`.
 */
export function crest(who: Bearer, size = 24, own = false): HTMLElement {
  const id = crestOf(who.name, who.crest), img = h('img', { loading: 'lazy', decoding: 'async', alt: '', onerror: () => img.remove() }); img.src = src(id);
  return h('span', { class: `crest ${id[0] === 't' ? 'tint' : 'peint'}${own && !who.color ? ' sans' : ''}`, 'aria-hidden': 'true', style: { '--h': size + 'px', ...(own ? { '--c': who.color ? COLORS[who.color].hex : '#6f7780' } : {}) } }, img);
}

/** Donne aux places les couleurs de cette partie. Sans couleurs (partie ancienne, ou hors partie), celles du thème reviennent. */
export function paint(seats: { color?: ColorId }[] = []) {
  const st = document.documentElement.style;
  for (let i = 0; i < 5; i++) { const c = seats[i]?.color; if (c) st.setProperty('--p' + i, COLORS[c].hex); else st.removeProperty('--p' + i); }
}

/** Contour intérieur des écus gris, en fraction de l'image : là où la couleur se voit. Le même que dans style.css. */
const FIELD = [[50, 7], [66, 13], [91, 16], [92, 40], [86, 62], [71, 83], [50, 95], [29, 83], [14, 62], [8, 40], [9, 16], [34, 13]];
/** Le même blason dans une image carrée, pour la vidéo. Rend null si l'image ne se charge pas. */
export async function crestImage(who: Bearer, color: string, size = 160): Promise<HTMLCanvasElement | null> {
  const id = crestOf(who.name, who.crest), img = new Image(); img.src = src(id); try { await img.decode(); } catch { return null; }
  const el = document.createElement('canvas'); el.width = el.height = size; const c = el.getContext('2d')!, w = (size * img.width) / img.height, x = (size - w) / 2;
  if (id[0] === 't') { c.fillStyle = color; c.beginPath(); FIELD.forEach(([a, b], i) => c[i ? 'lineTo' : 'moveTo'](x + (a * w) / 100, (b * size) / 100)); c.fill(); }
  c.imageSmoothingQuality = 'high'; c.drawImage(img, x, 0, w, size); return el;
}

/** L'apparence gardée sur l'appareil : elle sert aux parties solo, avec ou sans compte. */
export const myLook = (): Look => store.get<Look>('look', {});

/** Choix du blason et de la couleur. `name` sert au blason par défaut. Rend le choix en cours dans `look`. */
export function lookPicker(start: Look, name: () => string) {
  let look: Look = { ...start }, tab = start.crest?.startsWith('c-') ? 'c' : 't';
  const preview = h('div', { class: 'look-now' }), dots = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Couleur préférée' }), grid = h('div', { class: 'crests', role: 'group', 'aria-label': 'Blason' }), tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Sorte de blason' });
  const color = () => (look.color ? COLORS[look.color].hex : '#6f7780');
  const show = () => {
    const id = crestOf(name(), look.crest); preview.replaceChildren(crest({ ...look, name: name() }, 76, true), h('p', {}, h('strong', {}, CRESTS[id]), h('small', {}, look.color ? COLORS[look.color].name : 'Aucune couleur préférée')));
    grid.style.setProperty('--c', color()); for (const b of [...dots.children, ...grid.children] as HTMLElement[]) { const on = b.dataset.id === (b.parentElement === dots ? look.color ?? '' : id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
  };
  const fill = () => {
    tabs.replaceChildren(...([['t', 'À ma couleur'], ['c', 'Déjà peints']] as const).map(([k, l]) => h('button', { type: 'button', class: k === tab ? 'on' : '', 'aria-pressed': String(k === tab), onclick: () => { tab = k; fill(); } }, l)));
    grid.replaceChildren(...Object.entries(CRESTS).filter(([id]) => id[0] === tab).map(([id, label]) => h('button', { type: 'button', 'data-id': id, 'aria-label': label, title: label, onclick: () => { look = { ...look, crest: id }; show(); } }, crest({ name: '', crest: id }, 58))));
    grid.scrollTop = 0; show();
  };
  dots.append(...(Object.keys(COLORS) as ColorId[]).map((c) => h('button', { type: 'button', 'data-id': c, 'aria-label': COLORS[c].name, title: COLORS[c].name, style: { '--c': COLORS[c].hex }, onclick: () => { look = { ...look }; if (look.color === c) delete look.color; else look.color = c; show(); } })));
  fill();
  return { el: h('div', { class: 'look' }, preview, h('div', { class: 'field' }, h('span', { class: 'label' }, 'Couleur préférée'), dots), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Blason'), tabs, grid)), look: () => look, show };
}
