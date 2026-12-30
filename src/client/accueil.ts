import { MAPS } from '../engine/engine';
import { MODE_NAMES, type GameSummary } from '../engine/protocol';
import { modeArt } from './art';
import type { localGames } from './session';
import { h, icon, s, timeLeft } from './ui';

type Solo = ReturnType<typeof localGames>[number];
/** Sur téléphone, une partie est une ligne ; sur PC, une fiche avec sa carte. Les deux textes sont dans la page, accueil.css choisit. */
const tel = (...x: any[]) => h('span', { class: 'sur-tel' }, x), pc = (...x: any[]) => h('span', { class: 'sur-pc' }, x);

/** Silhouette de la carte, une teinte par zone. */
function thumb(id: string | undefined) {
  const m = id ? MAPS[id] : undefined; if (!m) return h('span', { class: 'gmap' }, icon('zones', 34));
  const [x0, y0, x1, y1] = m.bbox;
  return h('span', { class: 'gmap', 'aria-hidden': 'true' }, s('svg', { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}` }, ...m.regions.map((r, i) => s('path', { d: r.d, class: 'z' + (i % 5) }))));
}

interface Card { line: string; title: string; map?: string; mode?: GameSummary['mode']; /** sous le nom, sur téléphone */ small: string; /** état, sur PC */ state: string; /** temps restant, sur PC */ left?: string; act?: string; theme: string; run: () => void }
const card = (c: Card) => h('button', { class: 'gamerow' + (c.act ? ' act' : ''), onclick: c.run }, h('i', { class: 'th ' + c.theme }), thumb(c.map),
  h('span', { class: 'grow' }, h('strong', {}, tel(c.line), pc(c.title)), h('small', { class: 'sur-tel' }, c.small),
    h('small', { class: 'sur-pc gwhere' }, c.mode && modeArt(c.mode, 24), [c.map && MAPS[c.map]?.name, c.mode && MODE_NAMES[c.mode]].filter(Boolean).join(' · ')),
    h('small', { class: 'sur-pc gstate' }, h('span', {}, c.state), c.left && h('span', { class: 'gleft', title: 'Temps restant pour ce tour' }, icon('hourglass', 15), c.left))),
  c.act && h('em', {}, tel('À toi'), pc(c.act)), icon('next', 16));

const section = (cls: string, title: string, cards: Card[]) => cards.length > 0 && h('section', { class: 'gsec ' + cls }, h('h2', { class: 'sur-pc' }, title, h('b', {}, cards.length)), h('div', { class: 'gcards' }, cards.map(card)));

/** Toutes les parties du joueur : d'abord celles qui l'attendent, puis les autres. Vide s'il n'en a aucune. */
export function gamesPanel(me: string | undefined, online: GameSummary[], solo: Solo[], open: (code: string) => void, resume: (id: string) => void): HTMLElement[] {
  const mine: Card[] = [], others: Card[] = [], alone: Card[] = [], over: Card[] = [];
  for (const g of online) {
    const i = g.names.indexOf(me ?? ''), foes = g.names.filter((_, k) => k !== i), done = g.status === 'over', lobby = g.status === 'lobby';
    const what = lobby ? 'en attente de joueurs' : done ? (g.myTurn ? 'choisis la carte de la revanche' : 'terminée') : 'tour ' + g.turn;
    (g.myTurn ? mine : done ? over : others).push({ line: g.names.join(', '), title: foes.length ? 'Contre ' + foes.join(', ') : 'Salon ' + g.code, map: g.map, mode: g.mode, small: `${g.code} · ${what}`, state: what[0].toUpperCase() + what.slice(1),
      left: g.status === 'playing' && g.deadline ? timeLeft(g.deadline) : undefined, act: g.myTurn ? (done ? 'Choisir' : lobby ? 'Ouvrir' : 'Jouer') : undefined, theme: g.theme, run: () => open(g.code) });
  }
  for (const g of solo) {
    const done = g.state.winner !== null, title = (g.sim ? 'Simulation contre ' : 'Solo contre ') + g.names.slice(1).join(', '), state = done ? 'Terminée' : `Tour ${g.state.turn}`;
    (done ? over : alone).push({ line: title, title, map: g.state.settings.mapId, mode: g.state.settings.mode, small: state, state, theme: g.theme, run: () => resume(g.id) });
  }
  const all = [section('tour', 'À toi de jouer', mine), section('attente', mine.length ? 'Les autres réfléchissent' : 'Parties en cours', others), section('solo', 'Contre l’IA', alone), section('finies', 'Terminées', over)].filter((x) => x !== false);
  return all.length ? [h('h2', { class: 'sur-tel' }, 'Tes parties'), ...all] : [];
}
/** Sur PC, la place des parties n'est jamais vide. */
export const noGames = () => h('div', { class: 'form nogame sur-pc' }, h('h2', {}, 'Aucune partie en cours'), h('p', {}, 'Lance une nouvelle partie et invite tes amis, ou rejoins la leur avec un code.'));
