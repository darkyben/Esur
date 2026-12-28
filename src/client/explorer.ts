import { FACTIONS, MAPS, NEUTRAL, OFFERED, OFFER_SIZE, PLAYABLE, isMap } from '../engine/engine';
import { art, folkArt, powerArt } from './art';
import { MapView } from './mapview';
import type { Host } from './profile';
import { mapPicker } from './rematch';
import { h, icon, plural, store } from './ui';

/** Les deux boutons de l'accueil : parcourir les cartes et les peuples sans lancer de partie. */
export const explorerButtons = (maps: () => void, folks: () => void) => h('div', { class: 'explore-links' },
  h('button', { class: 'btn', onclick: maps }, art('carte-campagne', 'zones', 40), 'Voir les cartes'),
  h('button', { class: 'btn', onclick: folks }, art('casque-etendards', 'user', 40), 'Voir les peuples'));

const back = (host: Host) => h('button', { class: 'ib', 'aria-label': 'Retour', onclick: () => { host.go('/'); host.home(); } }, icon('back'));
export const osmCredit = () => h('p', { class: 'note' }, 'Données : © les contributeurs d’', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap'), ' (ODbL)');

/** Une carte vide de joueurs : ses zones, leurs bonus, et les voisins de la région touchée. */
export function mapsPage(host: Host, want: string | undefined, play: (id: string) => void) {
  const saved = store.get('map', OFFERED[0]);
  let id = isMap(want) ? want : isMap(saved) ? saved : OFFERED[0], view: MapView, zone: number | null = null, region: number | null = null;
  const stage = h('div', { class: 'explore-map' }), info = h('div', { class: 'explore-info', 'aria-live': 'polite' }), list = h('div', { class: 'explore-list' });
  const paint = () => {
    const m = MAPS[id], T = m.territories;
    view.render({ owner: T.map(() => NEUTRAL), armies: T.map(() => null), me: 0, region: zone, selected: region === null ? undefined : new Set([region]), links: region === null ? undefined : new Set([region]) });
    const z = zone === null ? null : m.regions[zone], t = region === null ? null : T[region];
    info.replaceChildren(...(t ? [h('strong', {}, t.name), h('p', {}, `${m.regions[t.region].name}, +${m.regions[t.region].value} par tour. ${plural(t.adj.length, 'région voisine', 'régions voisines')}${t.hill ? '. Colline du mode Trois collines' : ''}.`)]
      : z ? [h('strong', {}, `${z.name}, +${z.value} par tour`), h('p', {}, `${plural(z.members.length, 'région')} à tenir : ${z.members.map((i) => T[i].name).join(', ')}.`)]
        : [h('strong', {}, m.name), h('p', {}, `${T.length} régions, ${m.regions.length} zones. Touche une zone pour voir ses régions, ou une région pour voir ses voisines.`)]));
    list.querySelectorAll<HTMLElement>('.zrow').forEach((b) => { const on = Number(b.dataset.zone) === zone; b.classList.toggle('full', on); b.setAttribute('aria-pressed', String(on)); });
  };
  const pickZone = (r: number | null) => {
    zone = r === zone ? null : r; region = null; paint();
    if (zone === null) return view.fit();
    view.fit(true, MAPS[id].regions[zone].members); list.scrollTop = 0;
    const row = list.querySelector<HTMLElement>(`[data-zone="${zone}"]`); if (row) list.scrollTop = row.offsetTop - list.offsetTop - 6;
  };
  const open = () => {
    const m = MAPS[id]; view?.destroy(); stage.replaceChildren(); zone = region = null;
    const v = view = new MapView(stage, m, 'fantastique'); v.pad = { top: 14, bottom: 14, left: 10, right: 10 };
    v.onRegion = pickZone; v.onTap = (t) => { region = t === region ? null : t; zone = null; paint(); };
    v.onFrame = () => { if (!stage.isConnected) v.destroy(); }; // page quittée : la zone qui respire s'arrête
    const rows = m.regions.map((z, i) => ({ z, i })).sort((a, b) => b.z.value - a.z.value || a.z.name.localeCompare(b.z.name, 'fr'));
    list.replaceChildren(h('div', { class: 'zlist' }, rows.map(({ z, i }) => h('button', { class: 'zrow', 'data-zone': i, onclick: () => pickZone(i) }, h('b', { style: { background: v.colorOf(i) } }, z.value), h('span', { class: 'grow' }, z.name), h('small', {}, plural(z.members.length, 'région'))))),
      h('p', { class: 'note' }, `Collines du mode Trois collines : ${m.hills.map((t) => m.territories[t].name).join(', ')}.`), id === 'tremac' ? osmCredit() : '');
    list.scrollTop = 0; paint(); v.fit(false);
  };
  host.page('explore', h('div', { class: 'explore-head' }, h('div', { class: 'row' }, back(host), h('h1', { class: 'sub grow' }, 'Cartes'), h('button', { class: 'btn primary small', onclick: () => play(id) }, 'Jouer ici')),
    mapPicker(id, (to) => { if (to === id) return; id = to; if (location.pathname.startsWith('/cartes')) history.replaceState(null, '', '/cartes/' + id); open(); })), stage, h('aside', { class: 'explore-side' }, info, list));
  open();
}

/** Les peuples ouverts aux joueurs, lus dans le moteur : un nouveau peuple apparaît ici tout seul. */
export function folksPage(host: Host, play: () => void) {
  host.page('folks-page', h('div', { class: 'row' }, back(host), h('h1', { class: 'sub grow' }, 'Peuples'), h('button', { class: 'btn primary small', onclick: play }, 'Jouer avec')),
    h('p', {}, `${PLAYABLE.length} peuples, un pouvoir chacun. Dans une partie avec les peuples activés, tu en choisis un parmi ${OFFER_SIZE} tirés au sort au premier tour.`),
    h('ul', { class: 'folk-grid' }, PLAYABLE.map((f) => { const d = FACTIONS[f]; return h('li', { class: 'form' }, folkArt(f, 72), h('div', { class: 'grow' }, h('h2', {}, d.name), h('p', { class: 'does' }, powerArt(f, 30), h('span', {}, d.desc)), d.lore && h('em', {}, d.lore))); })));
}
