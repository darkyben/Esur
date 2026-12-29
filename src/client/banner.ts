import { BANNERS, BANNER_THEMES } from '../engine/bannieres';
import { bannerOf } from '../engine/look';
import { themed } from './crest';
import { h } from './ui';

/** La bannière d'un clan. Sans choix, elle est tirée de son nom. */
export function banner(clan: { name: string; banner?: string }, size = 32): HTMLElement {
  const img = h('img', { loading: 'lazy', decoding: 'async', alt: '', onerror: () => img.remove() }); img.src = `/bannieres/${bannerOf(clan.name, clan.banner)}.webp`;
  return h('span', { class: 'banner', 'aria-hidden': 'true', style: { '--h': size + 'px' } }, img);
}

/** Choix d'une bannière. `name` sert à celle par défaut. `value()` rend l'identifiant choisi, ou undefined ; `show()` est à rappeler quand le nom change. */
export function bannerPicker(start: string | undefined, name: () => string) {
  let mine = start;
  const preview = h('div', { class: 'look-now' });
  const all = themed(BANNER_THEMES, BANNERS, start && bannerOf('', start), (id) => banner({ name: '', banner: id }, 66), (id) => { mine = id; show(); });
  const show = () => { const id = bannerOf(name(), mine); preview.replaceChildren(banner({ name: '', banner: id }, 96), h('p', {}, h('strong', {}, BANNERS[id]))); all.mark(id); };
  show();
  return { el: h('div', { class: 'look' }, preview, h('div', { class: 'field' }, h('span', { class: 'label' }, 'Bannière'), all.tabs, all.grid)), value: () => mine, show };
}
