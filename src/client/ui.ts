type Child = Node | string | number | null | undefined | false | Child[];
/** Crée un élément. Les textes passent toujours par textContent : aucun pseudo ne peut injecter de HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...kids: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, String(b));
    else if (k === 'value') (el as any).value = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  const add = (c: Child): void => { if (Array.isArray(c)) c.forEach(add); else if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c)); };
  kids.forEach(add);
  return el;
}
export const NS = 'http://www.w3.org/2000/svg';
export function s(tag: string, attrs: Record<string, string | number> = {}, ...kids: (Node | string)[]): SVGElement {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  el.append(...kids);
  return el;
}
const ICONS: Record<string, string> = {
  info: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 11v5.500M12 7.500v.1',
  couronne: 'M4 18L3 7l5.500 5L12 4l3.500 8L21 7l-1 11zM5 21h14',
  ordre: 'M4 7c8 0 13 3 13 11M12.500 14l4.500 5 4-5.500', prev: 'M19 5l-9 7 9 7zM6 5v14', hourglass: 'M6 3h12M6 21h12M7.500 3v3.500L12 12l4.500-5.500V3M7.500 21v-3.500L12 12l4.500 5.500V21M10 18.500h4', arrow: 'M2 10h13V6l7 6-7 6v-4H2z', next: 'M5 5l8 7-8 7zM16 5h3v14h-3z', check: 'M4 12.5l5 5L20 6.5', close: 'M6 6l12 12M18 6L6 18', list: 'M4 6h16M4 12h16M4 18h10',
  zones: 'M4 6l6-2 5 2 5-2v14l-5 2-5-2-6 2zM10 4v14M15 6v14', cards: 'M8 4h11v15H8zM5 7v14h10', log: 'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7',
  menu: 'M4 7h16M4 12h16M4 17h16', fit: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', play: 'M7 4l13 8-13 8z', pause: 'M7 5v14M17 5v14', step: 'M5 5l9 7-9 7zM18 5v14',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', back: 'M15 5l-7 7 7 7', share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  renfort: 'M12 3l7 7h-4v5H9v-5H5zM7 20h10', echange: 'M4 8h14l-4-4M20 16H6l4 4', bombe: 'M10 21a7 7 0 100-14 7 7 0 000 14zM14 8l3-3 2 1M20 2v2M22 5h-2',
  eclaireur: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6z', rempart: 'M4 21V8h3v3h3V8h4v3h3V8h3v13zM10 21v-5h4v5',
  leurre: 'M3 8c6-3 12-3 18 0 0 6-3 9-6 9-2 0-2-2-3-2s-1 2-3 2c-3 0-6-3-6-9zM7 11h3M14 11h3', pacte: 'M5 3c0 4 2 5 3 6M19 3c0 4-2 5-3 6M12 21a7 7 0 100-14 7 7 0 000 14zM9.500 13v1M14.500 13v1M10 17.500h4',
  quitte: 'M12 20a8 8 0 100-16 8 8 0 000 16zM9 9.500l6 5M15 9.500l-6 5', placement: 'M4 20h16M6 20v-6h3v6M11 20V10h3v10M16 20V5h3v15', assurance: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM8.500 12l2.500 2.500 4.500-5', embuscade: 'M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6zM4 20L20 4',
  patate: 'M8 21c-4-1-5-5-3-8 1-3 4-3 6-4s4-2 7 0c3 3 2 8-2 10-3 2-5 3-8 2zM9 5c-1-1 1-2 0-3M14 5c-1-1 1-2 0-3', retard: 'M12 21a8 8 0 100-16 8 8 0 000 16zM12 9v4l3 2M9 2h6', tresor: 'M4 5l5-2 6 2 5-2v16l-5 2-6-2-5 2zM8 9l1 2 2 1M14 13l4 4M18 13l-4 4', colons: 'M3 6h13v8H3zM16 9h3l2 3v2h-5M7 19a2 2 0 100-4 2 2 0 000 4zM17 19a2 2 0 100-4 2 2 0 000 4z', appel: 'M4 10v4h4l9 5V5l-9 5zM20 9c1 2 1 4 0 6',
  again: 'M5 12a7 7 0 107-7H7M10.500 1.500L7 5l3.500 3.500', video: 'M3 6h12v12H3zM15 10.500l6-3.500v10l-6-3.500z', wide: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  right: 'M9 5l7 7-7 7', skip: 'M3 5l8 7-8 7zM12.500 5l8 7-8 7z', grip: 'M5 8h14M5 12h14M5 16h14',
  hill: 'M12 2l2.6 6 6.4.6-4.800 4.300 1.400 6.300L12 16l-5.600 3.200 1.400-6.300L3 8.600 9.400 8z', bell: 'M6 17V11a6 6 0 0112 0v6l2 2H4zM10 21h4', bot: 'M5 9h14v10H5zM12 9V5M9 13v2M15 13v2',
  cible: 'M12 20a8 8 0 100-16 8 8 0 000 16zM12 15a3 3 0 100-6 3 3 0 000 6zM12 1.500v5M12 17.500v5M1.500 12h5M17.500 12h5',
  bag: 'M4 11h16l-1.5 9h-13zM7 11c0-9 10-9 10 0M4 11l8 5 8-5', chest: 'M3 11c0-4 2-6 4-6h10c2 0 4 2 4 6v8H3zM3 11h18M12 9v5', user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-5 4-7 8-7s8 2 8 7',
};
export function icon(name: string, size = 20): SVGElement {
  return s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.9, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: 'ic' }, s('path', { d: ICONS[name] }));
}
/** Icône qui devient une pièce de métal sculptée dans le thème fantastique (voir fantasy.css), et reste au trait ailleurs. */
export const glyph = (name: string, line: string, size = 20) => h('span', { class: 'gl gl-' + name, 'aria-hidden': 'true' }, icon(line, size));
let toastTimer = 0;
export function toast(text: string) {
  let el = document.querySelector<HTMLElement>('.toast');
  if (!el) { el = h('div', { class: 'toast', role: 'status' }); document.documentElement.append(el); /* hors du body : le message survit à un changement de page */ }
  el.textContent = text; el.classList.add('on');
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => el!.classList.remove('on'), 2600);
}
export function modal(title: string, body: Child, actions: { label: string; primary?: boolean; run?: () => void }[] = [{ label: 'Fermer' }]): () => void {
  const prev = document.activeElement as HTMLElement | null;
  const close = () => { box.remove(); prev?.focus?.(); };
  const box = h('div', { class: 'veil', onclick: (e: Event) => { if (e.target === box) close(); }, onkeydown: (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === 'Escape') close(); } },
    h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }, h('h2', {}, title), h('div', { class: 'modal-body' }, body),
      h('div', { class: 'row end' }, actions.map((a) => h('button', { class: a.primary ? 'btn primary' : 'btn', onclick: () => { close(); a.run?.(); } }, a.label)))));
  document.body.append(box); box.querySelector<HTMLElement>('.btn.primary, .btn')?.focus({ preventScroll: true }); // une longue fenêtre s'ouvre en haut
  return close;
}
export const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem('esur:' + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k: string, v: unknown) { try { v === null ? localStorage.removeItem('esur:' + k) : localStorage.setItem('esur:' + k, JSON.stringify(v)); } catch { /* stockage indisponible */ } },
};
/** Animations du jeu : toujours actives, sauf si le joueur les coupe dans le menu (le réglage du téléphone ne compte pas, à la demande de ben). */
export const motion = { calm: store.get('calme', false), set(calm: boolean) { this.calm = calm; store.set('calme', calm || null); document.documentElement.toggleAttribute('data-calme', calm); } };
document.documentElement.toggleAttribute('data-calme', motion.calm);
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n > 1 ? many : one}`;
/** Temps avant une échéance : « 2 j 4 h », « 5 h 12 min », « 8 min ». */
export function timeLeft(until: number): string {
  const m = Math.max(0, Math.round((until - Date.now()) / 60000)); if (!m) return 'Échéance atteinte';
  return m >= 2880 ? `${Math.floor(m / 1440)} j ${Math.floor((m % 1440) / 60)} h` : m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`;
}
