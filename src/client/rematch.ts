import { OFFERED, SIMON } from '../engine/engine';
import type { Packet } from '../engine/protocol';
import { drawShape, mapName, shapeOf } from './cartes';
import type { Session } from './session';
import { h, icon, toast } from './ui';

/** Grille des cartes proposées. */
export function mapPicker(val: string, set: (id: string) => void) {
  const box = h('div', { class: 'maps', role: 'group', 'aria-label': 'Carte' });
  const card = (id: string) => {
    const m = shapeOf(id)!;
    return h('button', { type: 'button', class: 'pick' + (val === id ? ' on' : ''), 'aria-pressed': String(val === id), onclick: () => { val = id; set(id); draw(); } },
      drawShape(m, undefined, { 'aria-hidden': 'true' }), h('strong', {}, m.name), h('small', {}, `${m.lands} régions, ${m.zones.length} zones`));
  };
  const draw = () => box.replaceChildren(...OFFERED.filter((id) => !SIMON.includes(id)).map(card), h('p', { class: 'maps-head' }, h('strong', {}, 'Simon’s map'), h('small', {}, 'Des monuments à prendre, et leur histoire')), ...SIMON.map(card));
  draw(); requestAnimationFrame(() => { const on = box.querySelector<HTMLElement>('.on'); if (on && box.scrollWidth > box.clientWidth) box.scrollLeft = on.offsetLeft - box.offsetLeft - (box.clientWidth - on.offsetWidth) / 2; }); return box;
}

const left = (until: number) => { const m = Math.max(1, Math.ceil((until - Date.now()) / 60000)); return m >= 60 ? `${Math.round(m / 60)} h` : `${m} min`; };
/** Ce que dit la barre du bas une fois la partie finie, et le nom du bouton qui ouvre la fenêtre. */
export function rematchLine(p: Packet, local: boolean): { text: string; button: string } {
  const r = p.rematch;
  if (local) return { text: 'Choisis une carte pour la revanche.', button: 'Revanche' };
  if (!r) return { text: '', button: '' };
  const out = r.out.includes(p.me);
  if (r.code) return out ? { text: 'La revanche se joue sans toi.', button: '' } : { text: `La revanche est lancée : ${mapName(r.map!)}.`, button: 'Jouer' };
  if (out) return { text: 'Tu ne rejoues pas.', button: 'Revanche' };
  return { text: r.can ? 'À toi de choisir la carte de la revanche.' : `${r.name} choisit la carte de la revanche.`, button: 'Revanche' };
}

/** Le contenu de la fenêtre de fin : choisir la carte, attendre celui qui choisit, ou entrer dans la revanche. */
export class RematchBox {
  el = h('div', { class: 'stack rematch' }); private map: string; private busy = false; private shown = '';
  constructor(private ses: Session, private enter: (to: string | Session) => void) { this.map = OFFERED.includes(ses.packet.settings.mapId) ? ses.packet.settings.mapId : OFFERED[0]; this.draw(); }
  private async act(run: () => Promise<void>) {
    if (this.busy) return; this.busy = true; this.draw(true);
    try { await run(); } catch (e) { toast((e as Error).message); }
    this.busy = false; this.draw(true);
  }
  private launch = () => this.act(async () => { this.enter(await this.ses.rematch(this.map)); });
  /** Redessine si l'état a changé, sans voler le choix en cours. */
  draw(force = false) {
    const p = this.ses.packet, r = p.rematch, key = JSON.stringify(r ?? null); if (!force && key === this.shown) return; this.shown = key;
    const sit = (out: boolean, label: string) => h('button', { class: 'btn', disabled: this.busy, onclick: () => this.act(() => this.ses.sitOut!(out)) }, label);
    const choose = (text: string) => [h('p', {}, text), mapPicker(this.map, (id) => { this.map = id; }), h('button', { class: 'btn primary big', disabled: this.busy, onclick: this.launch }, icon('play', 18), this.busy ? 'Lancement…' : 'Lancer la revanche')];
    if (this.ses.local) return this.el.replaceChildren(...choose('Revanche : choisis la carte.'));
    if (!r) return this.el.replaceChildren();
    if (r.out.includes(p.me)) return this.el.replaceChildren(h('p', {}, r.code ? 'La revanche se joue sans toi.' : 'Tu ne joues pas la revanche.'), ...(r.code ? [] : [sit(false, 'Finalement, je rejoue')]));
    if (r.code) return this.el.replaceChildren(h('p', {}, `La revanche est lancée sur la carte ${mapName(r.map!)}.`), h('button', { class: 'btn primary big', onclick: () => this.enter(r.code!) }, icon('play', 18), 'Jouer la revanche'));
    const alone = p.seats.length - r.out.length < 2 || r.until === null, mine = r.picker === p.me, late = r.until !== null && Date.now() >= r.until;
    this.el.replaceChildren(...(r.can
      ? choose(alone ? 'Revanche : choisis la carte.' : late ? 'La revanche attend une carte. Le premier qui choisit lance la partie pour tout le monde.' : `Revanche : c’est à toi de choisir la carte. La partie repart aussitôt avec les mêmes joueurs.`)
      : [h('p', {}, h('strong', {}, r.name), ' choisit la carte de la revanche. Elle démarre dès son choix, et tu y es déjà inscrit.'), h('p', { class: 'note' }, r.until ? `Sans choix d’ici ${left(r.until)}, n’importe quel joueur pourra choisir.` : '')]),
      ...(alone && mine ? [] : [sit(true, 'Je ne rejoue pas')]));
  }
}
