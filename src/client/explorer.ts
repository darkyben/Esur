import { CARD_TYPES, DEFAULTS, FACTIONS, MAPS, NEUTRAL, OFFERED, OFFER_SIZE, PLAYABLE, isMap, sitesOf } from '../engine/engine';
import { art, cardArt, folkArt, powerArt } from './art';
import { FOLK_SHORT } from './courts';
import { CARDS } from './game';
import { MapView } from './mapview';
import type { Host } from './profile';
import { needMap } from './cartes';
import { siteCard, siteList } from './monuments';
import { mapPicker } from './rematch';
import { h, icon, plural, store } from './ui';

/** Les boutons de l'accueil : parcourir les cartes, les peuples et les coffres sans lancer de partie. */
/** Aussi préchargées par vite.config.ts. */
export const EXPLORER_ART = ['carte-campagne', 'casque-etendards', 'coffre'] as const;
export const explorerButtons = (maps: () => void, folks: () => void, chests: () => void) => h('div', { class: 'explore-links' },
  h('button', { class: 'btn', onclick: maps }, art('carte-campagne', 'zones', 40, '', true), 'Voir les cartes'),
  h('button', { class: 'btn', onclick: folks }, art('casque-etendards', 'user', 40, '', true), 'Voir les peuples'),
  h('button', { class: 'btn', onclick: chests }, art('coffre', 'chest', 40, '', true), 'Voir les coffres'));

const back = (host: Host) => h('button', { class: 'ib', 'aria-label': 'Retour', onclick: () => { host.go('/'); host.home(); } }, icon('back'));
const OSM = new Set(['tremac', 'loire']);
/** Le crédit dû à OpenStreetMap, pour les cartes qui en viennent. */
export const osmCredit = (map = '') => (OSM.has(map) ? h('p', { class: 'note' }, 'Données : © les contributeurs d’', h('a', { href: 'https://www.openstreetmap.org/copyright', target: '_blank', rel: 'noopener' }, 'OpenStreetMap'), ' (ODbL)') : '');

/** Une carte vide de joueurs : ses zones, leurs bonus, et les voisins de la région touchée. */
export function mapsPage(host: Host, want: string | undefined, play: (id: string) => void) {
  const saved = store.get('map', OFFERED[0]);
  let id = isMap(want) ? want : isMap(saved) ? saved : OFFERED[0], view: MapView, zone: number | null = null, region: number | null = null;
  const stage = h('div', { class: 'explore-map' }), info = h('div', { class: 'explore-info', 'aria-live': 'polite' }), list = h('div', { class: 'explore-list' });
  const paint = () => {
    const m = MAPS[id], T = m.territories, sites = sitesOf(m);
    view.render({ owner: T.map(() => NEUTRAL), armies: T.map(() => null), me: 0, region: zone, selected: region === null ? undefined : new Set([region]), links: region === null ? undefined : new Set([region]) });
    const z = zone === null ? null : m.regions[zone], t = region === null ? null : T[region];
    info.replaceChildren(...(t ? [h('strong', {}, t.site?.name ?? t.name), t.site ? siteCard(t.site, t.name) : '', h('p', {}, `${m.regions[t.region].name}, +${m.regions[t.region].value} par tour. ${plural(t.adj.length, 'région voisine', 'régions voisines')}${t.hill ? '. Colline du mode Trois collines' : ''}.`)]
      : z ? [h('strong', {}, `${z.name}, +${z.value} par tour`), h('p', {}, `${plural(z.members.length, 'région')} à tenir : ${z.members.map((i) => T[i].name).join(', ')}.`)]
        : [h('strong', {}, m.name), h('p', {}, `${T.length} régions, ${m.regions.length} zones${sites.length ? `, ${sites.length} monuments` : ''}. Touche une zone pour voir ses régions, ou une région pour voir ses voisines.`)]));
    list.querySelectorAll<HTMLElement>('.zrow').forEach((b) => { const on = Number(b.dataset.zone) === zone; b.classList.toggle('full', on); b.setAttribute('aria-pressed', String(on)); });
  };
  const pickZone = (r: number | null) => {
    zone = r === zone ? null : r; region = null; paint();
    if (zone === null) return view.fit();
    view.fit(true, MAPS[id].regions[zone].members); list.scrollTop = 0;
    const row = list.querySelector<HTMLElement>(`[data-zone="${zone}"]`); if (row) list.scrollTop = row.offsetTop - list.offsetTop - 6;
  };
  const open = async () => {
    const want = id; if (!MAPS[id]) { list.replaceChildren(); info.replaceChildren(h('p', { class: 'note' }, 'Chargement de la carte…')); }
    try { await needMap(want); } catch (e) { if (id === want) info.replaceChildren(h('p', {}, (e as Error).message)); return; }
    if (id !== want || !stage.isConnected) return;
    const m = MAPS[id]; view?.destroy(); stage.replaceChildren(); zone = region = null;
    const v = view = new MapView(stage, m, 'fantastique'); v.pad = { top: 14, bottom: 14, left: 10, right: 10 };
    v.onRegion = pickZone; v.onTap = (t) => { region = t === region ? null : t; zone = null; paint(); };
    v.onFrame = () => { if (!stage.isConnected) v.destroy(); }; // page quittée : la zone qui respire s'arrête
    const rows = m.regions.map((z, i) => ({ z, i })).sort((a, b) => b.z.value - a.z.value || a.z.name.localeCompare(b.z.name, 'fr'));
    list.replaceChildren(h('div', {}, h('div', { class: 'zlist' }, rows.map(({ z, i }) => h('button', { class: 'zrow', 'data-zone': i, onclick: () => pickZone(i) }, h('b', { style: { background: v.colorOf(i) } }, z.value), h('span', { class: 'grow' }, z.name), h('small', {}, plural(z.members.length, 'région'))))),
      sitesOf(m).length ? [h('p', { class: 'note' }, 'Monuments : chacun donne son effet à qui tient sa région.'), siteList(m, (t) => { region = t; zone = null; paint(); v.center(t); info.scrollTop = 0; })] : '',
      h('p', { class: 'note' }, `Collines du mode Trois collines : ${m.hills.map((t) => m.territories[t].name).join(', ')}.`), osmCredit(id)));
    list.scrollTop = 0; paint(); v.fit(false);
  };
  host.page('explore', h('div', { class: 'explore-head' }, h('div', { class: 'row' }, back(host), h('h1', { class: 'sub grow' }, 'Cartes'), h('button', { class: 'btn primary small', onclick: () => play(id) }, 'Jouer ici')),
    mapPicker(id, (to) => { if (to === id) return; id = to; if (location.pathname.startsWith('/cartes')) history.replaceState(null, '', '/cartes/' + id); void open(); })), stage, h('aside', { class: 'explore-side' }, info, list));
  void open();
}

interface Entry { pic: (size: number) => HTMLElement; name: string; desc: string; /** Quelques mots, pour la liste. */ short?: string; power?: HTMLElement; lore?: string }
/** Une collection, en galerie ou en liste. La liste tient sur un écran, sans la barre de menu, pour une capture à envoyer. */
function catalog(host: Host, o: { title: string; headline: string; intro: string; items: Entry[]; play: () => void }) {
  const draw = (list: boolean) => {
    const view = (label: string, on: boolean) => h('button', { type: 'button', class: on === list ? 'on' : '', 'aria-pressed': String(on === list), onclick: () => { if (on === list) return; store.set('liste', on || null); draw(on); scrollTo(0, 0); } }, label);
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Affichage' }, view('Galerie', false), view('Liste', true));
    if (list) return host.page('folks-page as-list', h('div', { class: 'row' }, back(host), h('h1', { class: 'sub grow' }, o.headline), seg),
      h('ul', { class: 'folk-lines', style: { '--n': o.items.length } }, o.items.map((x) => h('li', {}, x.pic(24), h('strong', {}, x.name), h('span', {}, x.short ?? x.desc)))));
    host.page('folks-page', h('div', { class: 'row' }, back(host), h('h1', { class: 'sub grow' }, o.title), h('button', { class: 'btn primary small', onclick: o.play }, 'Jouer avec')), h('p', {}, o.intro), seg,
      h('ul', { class: 'folk-grid' }, o.items.map((x) => h('li', { class: 'form' }, x.pic(72), h('div', { class: 'grow' }, h('h2', {}, x.name), h('p', { class: 'does' }, x.power, h('span', {}, x.desc)), x.lore && h('em', {}, x.lore))))));
  };
  draw(store.get('liste', false));
}

/** Les peuples ouverts aux joueurs, lus dans le moteur : un nouveau peuple apparaît ici tout seul. */
export const folksPage = (host: Host, play: () => void) => catalog(host, { title: 'Peuples', headline: `LASTOMBÉ : les ${PLAYABLE.length} peuples`, play,
  intro: `${PLAYABLE.length} peuples, un pouvoir chacun. Dans une partie avec les peuples activés, tu en choisis un parmi ${OFFER_SIZE} tirés au sort au premier tour.`,
  items: PLAYABLE.map((f) => ({ pic: (size) => folkArt(f, size), name: FACTIONS[f].name, desc: FACTIONS[f].desc, short: FOLK_SHORT[f], power: powerArt(f, 30), lore: FACTIONS[f].lore })) });

/** Les cartes à jouer qu'un coffre peut contenir, lues dans le moteur elles aussi. */
export function chestsPage(host: Host, play: () => void) {
  const types = CARD_TYPES.filter((c) => DEFAULTS.chest[c] > 0);
  catalog(host, { title: 'Coffres', headline: `LASTOMBÉ : ${types.length} cartes de coffre`, play,
    intro: `Avec les creeps activés, prendre un territoire gardé te donne son coffre : une carte au hasard parmi ces ${types.length}. Tu la gardes et tu la joues quand tu veux, sauf la Patate chaude, qui se déclenche aussitôt.`,
    items: types.map((c) => ({ pic: (size) => cardArt(c, size), name: CARDS[c].name, desc: CARDS[c].desc })) });
}
