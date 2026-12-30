import type { Waiting } from '../engine/protocol';
import { api } from './session';
import { merge, nextOf, titleFor, type Here } from './suivante';
import { h, icon, plural, toast } from './ui';

/* Le repère « suis-je attendu » : un sablier en haut à droite de toutes les pages, partie comprise.
   En or avec le nombre de parties qui attendent le joueur, gris s'il n'y en a aucune. Un clic ouvre la suivante. */
const EVERY = 60_000, HIDDEN = 300_000, FRESH = 5_000;
interface Setup { /** un joueur est connu et le serveur répond */ on: () => boolean; open: (code: string) => unknown }
let list: Waiting[] = [], at = 0, asked = 0, here: Here | null = null, busy = false, setup: Setup = { on: () => false, open: () => {} };

function dress(b: HTMLElement) {
  const n = merge(list, here).length, label = n ? `${plural(n, 'partie')} ${n > 1 ? 'attendent' : 'attend'} tes ordres. Aller à la prochaine` : 'Aucune partie ne t’attend';
  b.classList.toggle('on', n > 0); b.title = label; b.setAttribute('aria-label', label);
  b.replaceChildren(icon('hourglass', 21), ...(n ? [h('b', { 'aria-hidden': 'true' }, n > 99 ? '99+' : n)] : []));
}
/** Le bouton, et le titre de l'onglet : il se lit aussi depuis un autre onglet. */
function redraw() {
  document.querySelectorAll<HTMLElement>('.attendu').forEach(dress);
  document.title = titleFor(merge(list, here).length);
}
/** Le bouton, ou rien sans joueur connu. */
export function waitingBtn() {
  if (!setup.on()) return null;
  if (Date.now() - asked > FRESH) void refresh();
  const b = h('button', { class: 'attendu', onclick: next }); dress(b); return b;
}
/** Une liste venue du serveur, ici ou avec les parties de l'accueil. */
export function setWaiting(l: Waiting[]) { list = l; at = asked = Date.now(); redraw(); }
/** Autre joueur sur cet appareil : rien de l'ancien ne doit rester. */
export function forgetWaiting() { list = []; at = Date.now(); asked = 0; redraw(); }
export function setHere(h: Here | null) { here = h; redraw(); }
async function refresh() {
  if (!setup.on()) return; const t = asked = Date.now();
  try { const r = await api<{ waiting: Waiting[] }>('/waiting'); if (at <= t && setup.on()) { list = r.waiting; at = t; redraw(); } } catch { /* on garde le dernier compte connu */ }
}
async function next() {
  if (busy) return; busy = true;
  try {
    await refresh(); const l = merge(list, here), to = nextOf(l, here?.code);
    if (to) await setup.open(to); else toast(l.length ? 'C’est cette partie qui t’attend' : 'Aucune partie ne t’attend pour l’instant');
  } finally { busy = false; }
}
/** Relu au retour dans l'app, puis chaque minute à l'écran, et toutes les cinq minutes dans un onglet caché, pour son titre. */
export function startWaiting(s: Setup) {
  setup = s;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  setInterval(() => { if (Date.now() - asked >= (document.hidden ? HIDDEN : EVERY)) void refresh(); }, 5000);
}
