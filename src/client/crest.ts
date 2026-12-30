import { CRESTS, CREST_THEMES } from '../engine/blasons';
import { COLORS, crestOf, type ColorId, type Look } from '../engine/look';
import { h, store } from './ui';

type Bearer = Look & { name: string };
export const crestSrc = (who: Bearer) => src(crestOf(who.name, who.crest));
const src = (id: string) => `/blasons/${id}.webp`;
/**
 * Le blason d'un joueur, avec une pastille à sa couleur pour le repérer sur la carte.
 * `now` : dessiné avec la page, sans apparaître après elle. La couleur est celle de l'élément parent (`.p0` à `.p4`), ou la préférée du joueur avec `own`.
 */
export function crest(who: Bearer, size = 24, own = false, now = false): HTMLElement {
  const id = crestOf(who.name, who.crest), img = h('img', { loading: now ? 'eager' : 'lazy', decoding: now ? 'sync' : 'async', alt: '', onerror: () => img.remove() }); img.src = src(id);
  return h('span', { class: `crest${own && !who.color ? ' sans' : ''}`, 'aria-hidden': 'true', style: { '--h': size + 'px', ...(own ? { '--c': who.color ? COLORS[who.color].hex : '#6f7780' } : {}) } }, img);
}

/** Donne aux places les couleurs de cette partie. Sans couleurs (partie ancienne, ou hors partie), celles du thème reviennent. */
export function paint(seats: { color?: ColorId }[] = []) {
  const st = document.documentElement.style;
  for (let i = 0; i < 5; i++) { const c = seats[i]?.color; if (c) st.setProperty('--p' + i, COLORS[c].hex); else st.removeProperty('--p' + i); }
}

/** Le même blason dans une image carrée, pour la vidéo. Rend null si l'image ne se charge pas. */
export async function crestImage(who: Bearer, color: string, size = 160): Promise<HTMLCanvasElement | null> {
  const id = crestOf(who.name, who.crest), img = new Image(); img.src = src(id); try { await img.decode(); } catch { return null; }
  const el = document.createElement('canvas'); el.width = el.height = size; const c = el.getContext('2d')!, w = (size * img.width) / img.height, x = (size - w) / 2;
  c.imageSmoothingQuality = 'high'; c.drawImage(img, x, 0, w, size);
  c.beginPath(); c.arc(x + w * 0.84, size * 0.82, w * 0.18, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = size * 0.04; c.strokeStyle = '#0d0e10'; c.stroke(); return el;
}

/** L'apparence gardée sur l'appareil : elle sert aux parties solo, avec ou sans compte. */
export const myLook = (): Look => store.get<Look>('look', {});

/**
 * Des images rangées par thème, un thème à la fois : les autres ne sont jamais chargées pour rien.
 * S'ouvre sur le thème de `start`. `mark` entoure l'image choisie.
 */
export function themed(themes: [string, string[]][], names: Record<string, string>, start: string | undefined, draw: (id: string) => HTMLElement, pick: (id: string) => void) {
  let tab = Math.max(0, themes.findIndex(([, ids]) => !!start && ids.includes(start))), on = start;
  const tabs = h('div', { class: 'themes', role: 'group', 'aria-label': 'Thème' }), grid = h('div', { class: 'crests', role: 'group' });
  const mark = (id?: string) => { on = id; for (const b of grid.children as Iterable<HTMLElement>) { b.classList.toggle('on', b.dataset.id === id); b.setAttribute('aria-pressed', String(b.dataset.id === id)); } };
  const fill = () => {
    [...tabs.children].forEach((b, i) => { b.classList.toggle('on', i === tab); b.setAttribute('aria-pressed', String(i === tab)); });
    grid.replaceChildren(...themes[tab][1].map((id) => h('button', { type: 'button', 'data-id': id, 'aria-label': names[id], title: names[id], onclick: () => pick(id) }, draw(id))));
    grid.scrollTop = 0; mark(on);
  };
  tabs.append(...themes.map(([l], i) => h('button', { type: 'button', onclick: () => { tab = i; fill(); } }, l))); fill();
  return { tabs, grid, mark };
}

/** Choix du blason et de la couleur. `name` sert au blason par défaut. Rend le choix en cours dans `look`. */
export function lookPicker(start: Look, name: () => string) {
  let look: Look = { ...start };
  const preview = h('div', { class: 'look-now' }), dots = h('div', { class: 'swatches', role: 'group', 'aria-label': 'Couleur préférée' });
  const crests = themed(CREST_THEMES, CRESTS, start.crest && crestOf('', start.crest), (id) => crest({ name: '', crest: id }, 58), (id) => { look = { ...look, crest: id }; show(); });
  const show = () => {
    const id = crestOf(name(), look.crest); preview.replaceChildren(crest({ ...look, name: name() }, 76, true), h('p', {}, h('strong', {}, CRESTS[id]), h('small', {}, look.color ? COLORS[look.color].name : 'Aucune couleur préférée')));
    for (const b of dots.children as Iterable<HTMLElement>) { const on = b.dataset.id === (look.color ?? ''); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); }
    crests.mark(id);
  };
  dots.append(...(Object.keys(COLORS) as ColorId[]).map((c) => h('button', { type: 'button', 'data-id': c, 'aria-label': COLORS[c].name, title: COLORS[c].name, style: { '--c': COLORS[c].hex }, onclick: () => { look = { ...look }; if (look.color === c) delete look.color; else look.color = c; show(); } })));
  show();
  return { el: h('div', { class: 'look' }, preview, h('div', { class: 'field' }, h('span', { class: 'label' }, 'Couleur préférée'), dots), h('div', { class: 'field' }, h('span', { class: 'label' }, 'Blason'), crests.tabs, crests.grid)), look: () => look, show };
}
