import { CALL_MAX, CARD_TYPES, COVER_BACK, COVER_COST, CREEP_ARMIES, DEFAULTS, FACTIONS, FUSE_TURNS, HUNT_CHESTS, MAPS, LURE_ARMIES, LURE_TURNS, MISSION_SIZE, NEUTRAL, PACT_ARMIES, PACT_DEBT, PACT_DUE, PLAYABLE, POTATO_COST, SAVE_BACK, SAVE_COST, SAVE_TURNS, UNKNOWN, attackRate, clash, called, cardArmies, fight, guardOf, shardsOf, sitesOf, walled, wildDefenseRate, type Card, type CardType, type FactionId, type Move, type Orders, type SeenEvent } from '../engine/engine';
import type { Film } from '../engine/film';
import type { Packet } from '../engine/protocol';
import { setHere, waitingBtn } from './attendu';
import { art, cardArt, modeArt, folkArt, powerArt } from './art';
import { needMap } from './cartes';
import { crest, paint } from './crest';
import { MapView, type Arrow } from './mapview';
import { openSite, siteBtn, siteCard, siteList, siteShort } from './monuments';
import { RematchBox, rematchLine } from './rematch';
import type { Session } from './session';
import { glyph, h, icon, modal, motion, plural, store, toast, timeLeft } from './ui';

export const CARDS: Record<CardType, { name: string; desc: string; pick: string[] }> = {
  renfort: { name: 'Renfort', desc: '+5 armées à placer ce tour-ci.', pick: [] },
  echange: { name: 'Échange', desc: 'Permute les armées de deux de tes territoires, même éloignés.', pick: ['Choisis le premier territoire', 'Choisis le second territoire'] },
  bombe: { name: 'Bombe', desc: 'Détruit la moitié des armées d’un territoire voisin.', pick: ['Choisis un territoire voisin à bombarder'] },
  eclaireur: { name: 'Longue-vue', desc: 'Au prochain tour, tu vois un territoire plus loin : les voisins de tes voisins.', pick: [] },
  rempart: { name: 'Rempart', desc: 'Un de tes territoires défend à 1,0 au lieu de 0,7 pendant ce tour.', pick: ['Choisis le territoire à protéger'] },
  leurre: { name: 'Leurre', desc: `Pendant ${LURE_TURNS} tours, les autres voient ${LURE_ARMIES} armées de trop sur un de tes territoires.`, pick: ['Choisis le territoire à gonfler'] },
  pacte: { name: 'Pacte du diable', desc: `+${PACT_ARMIES} armées à placer ce tour-ci. Ensuite, le diable en reprend ${PACT_DUE} par tour, jusqu’à ${PACT_DEBT}.`, pick: [] },
  quitte: { name: 'Quitte ou double', desc: 'À pile ou face : tes renforts de ce tour sont doublés, ou tous perdus.', pick: [] },
  placement: { name: 'Placement', desc: `Coûte ${SAVE_COST} renforts ce tour-ci. Dans ${SAVE_TURNS} tours, tu en reçois ${SAVE_BACK}.`, pick: [] },
  assurance: { name: 'Assurance', desc: `Coûte ${COVER_COST} renforts. Chaque territoire perdu ce tour-ci t’en rend ${COVER_BACK} au tour suivant.`, pick: [] },
  embuscade: { name: 'Embuscade', desc: 'Les autres croient un de tes territoires vide, jusqu’à ce qu’on l’attaque ou que ses armées en sortent.', pick: ['Choisis le territoire à cacher'] },
  patate: { name: 'Patate chaude', desc: `Jouée aussitôt : −${POTATO_COST} renforts par tour. Prends un territoire à un joueur pour la lui refiler.`, pick: [] },
  retard: { name: 'Bombe à retardement', desc: `Posée où tu veux, visible de tous. ${FUSE_TURNS} tours plus tard, elle rase le territoire, qui redevient neutre.`, pick: ['Choisis n’importe quel territoire'] },
  tresor: { name: 'Chasse au trésor', desc: `À la fin du tour, ${HUNT_CHESTS} coffres gardés apparaissent chez des neutres. Tout le monde les voit.`, pick: [] },
  colons: { name: 'Colons', desc: 'Parie sur un territoire que tu ne vois pas. Neutre, il est à toi. Sinon, aucun renfort ce tour-ci.', pick: ['Choisis un territoire que tu ne vois pas'] },
  appel: { name: 'Appel aux armes', desc: `Tes territoires vides reçoivent 1 armée chacun, utilisable tout de suite. ${CALL_MAX} au plus, le front d’abord.`, pick: [] },
};
type Mode = 'explorer' | 'renforts' | 'ordres';
/** Mode, nom, pièce sculptée, icône, touche du clavier (A, Z, E : côte à côte en azerty). */
const MODES: [Mode, string, string, string, string][] = [['explorer', 'Explorer', 'eclaireur', 'oeil', 'a'], ['renforts', 'Renforts', 'renfort', 'tour', 'z'], ['ordres', 'Ordres', 'ordre', 'fleche', 'e']];
type Tab = 'ordres' | 'zones' | 'cartes' | 'journal' | 'joueurs';
interface Draft extends Orders { hold: number[] }
/** À partir de ce stock de renforts, toucher une région ouvre aussi la bulle avec le curseur. */
const BIG_STOCK = 10;

export class GameScreen {
  root: HTMLElement; view!: MapView;
  private phase: Mode = 'renforts'; private links = new Set<number>();
  private draft: Draft = { cards: [], deploy: [], moves: [], hold: [] };
  private sel: number | null = null; private edit: Move | null = null; private region: number | null = null;
  /** Bulle ouverte sur un renfort. Jamais plus d'une bulle à la fois : celle-ci, ou celle de l'ordre `edit`. */
  private dep: number | null = null; private undo: Draft | null = null; private bubble = h('div', { class: 'bubble', role: 'dialog', 'aria-label': 'Armées à envoyer', hidden: true }); private bubbleKey = ''; private bubbleUp = true;
  private picking: { card: Card; got: number[] } | null = null;
  private tab: Tab | null = null; private mode: 'plan' | 'replay' = 'plan'; private busy = false;
  private hud = h('header', { class: 'hud' }); private ilot = h('nav', { class: 'ilot', 'aria-label': 'Commandes du tour' }); private dock = h('section', { class: 'dock', 'aria-label': 'Ordres' }); private side = h('aside', { class: 'side' });
  /** Petit écran : languettes repliées au bord droit, les ordres en haut et les joueurs en bas. Celle du bas est dans `dock`. */
  private flapO = h('section', { class: 'flap flap-ordres', 'aria-label': 'Ordres donnés' }); private flapJ = h('section', { class: 'flap flap-joueurs', 'aria-label': 'Joueurs' }); private low: Tab = 'zones'; private sorting = false;
  /** La sacoche, à droite de l'îlot : elle ouvre l'onglet Cartes, ou sur grand écran remonte la colonne jusqu'aux cartes et les fait ressortir. */
  private bag = h('button', { class: 'bag', onclick: () => (this.wide ? this.showCards() : this.toggleTab('cartes')) }); private lit = 0;
  private showCards() { this.side.scrollTop = 0; this.side.classList.add('lit'); clearTimeout(this.lit); this.lit = window.setTimeout(() => this.side.classList.remove('lit'), 1400); }
  private cap = h('div', { class: 'caption', role: 'status' });
  private clock = 0; private turnKey = ''; private rp = { playing: true, speed: store.get('speed', 1), skip: false, step: false, back: false, all: false, abort: 0 };

  constructor(private ses: Session, private exit: () => void, private enter: (to: string | Session) => void) {
    const p = ses.packet, stage = h('div', { class: 'stage' });
    this.root = h('main', { class: 'game' }, stage, this.hud, this.ilot, this.bag, this.side, this.cap,
      h('div', { class: 'zoom' }, this.ib('fit', 'Voir toute la carte', () => this.view.fit()), h('button', { class: 'ib', 'aria-label': 'Zoomer', onclick: () => this.view.zoomBy(1.5) }, '+'), h('button', { class: 'ib', 'aria-label': 'Dézoomer', onclick: () => this.view.zoomBy(1 / 1.5) }, '−')), this.flapO, this.flapJ, this.dock, this.bubble);
    document.documentElement.dataset.theme = p.theme;
    document.body.replaceChildren(this.root);
    paint(p.seats); this.view = new MapView(stage, this.map, p.theme); this.view.showHills = p.settings.mode === 'collines';
    if (location.hash === '#test') (window as any).esur = this;
    this.view.onTap = (t) => this.tap(t); this.view.onRegion = (r) => { if (this.mode === 'plan' && !this.picking) this.showRegion(r === this.region ? null : r); };
    this.view.onHold = (t) => this.hold(t); this.view.onFrame = () => this.placeBubble(false);
    ses.onChange = () => this.sync();
    document.addEventListener('keydown', this.key);
    this.clock = window.setInterval(() => { const c = this.ilot.querySelector('.clock'); if (c && this.mode === 'plan' && this.p.status !== 'over') c.textContent = this.timeLeft(); }, 20000);
    new ResizeObserver(() => { this.measure(); }).observe(this.dock);
    this.screen.addEventListener('change', this.reflow);
    this.sync(true); this.hint();
  }
  get p(): Packet { return this.ses.packet; }
  get v() { return this.p.view!; }
  get map() { return MAPS[this.p.settings.mapId]; }
  private screen = matchMedia('(min-width: 1000px)'); private reflow = () => { this.tab = null; this.draw(); };
  private get wide() { return this.screen.matches; }
  private ib(ic: string, label: string, run: () => void, cls = '') { return h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick: run }, icon(ic)); }
  private tn(t: number) { const d = this.map.territories[t]; return this.p.theme === 'spatial' ? d.sci : d.name; }
  private rn(r: number) { const d = this.map.regions[r]; return this.p.theme === 'spatial' ? d.sci : d.name; }
  private who(p: number) { return p < 0 ? 'Neutre' : p === this.p.me ? 'Toi' : this.p.seats[p].name; }

  /** Rien ne serait perdu à recharger la page : ni résolution en cours, ni envoi, ni cible à choisir. Les ordres, eux, sont gardés par save(). */
  get calm() { return !this.busy && !this.sorting && !this.picking && (this.mode === 'plan' || this.waiting); }
  /** De quoi rouvrir la partie au même endroit de la carte. */
  get mark() { return { code: this.p.code, local: this.ses.local, spot: this.view.spot }; }
  destroy() { setHere(null); this.ses.onChange = () => {}; this.fold(); this.closeEnd(); this.rp.abort++; this.view.destroy(); clearInterval(this.clock); this.screen.removeEventListener('change', this.reflow); document.removeEventListener('keydown', this.key); this.ses.close(); }
  private follow = (to: string | Session) => { this.closeEnd(); this.destroy(); this.enter(to); };
  private leave = () => { this.destroy(); this.exit(); };

  // ---------- Synchronisation avec la partie ----------
  private sync(first = false) {
    paint(this.p.seats); this.view.recolor(); this.tellHere();
    this.end?.box.draw();
    if (this.p.status === 'lobby' || !this.p.view) return;
    const key = this.p.code + ':' + this.v.turn + ':' + this.p.status;
    if (key !== this.turnKey) {
      this.rp.abort++; this.turnKey = key; this.sel = this.edit = this.dep = this.region = this.picking = null; this.phase = 'renforts'; this.links.clear();
      const saved = store.get<{ key: string; d: Draft } | null>('draft:' + this.p.code, null);
      this.draft = this.p.orders ? { ...structuredClone(this.p.orders), hold: [] } : saved?.key === key ? saved.d : { cards: [], deploy: [], moves: [], hold: [] };
      if (!this.left()) this.phase = 'ordres'; // rien à placer : directement les ordres
      const seen = store.get('seen:' + this.p.code, 0);
      if (this.p.replay && this.p.replay.turn > seen) {
        if (this.ses.local && !first) this.replay();
        else { this.mode = 'replay'; this.waiting = true; this.chestsAt(0); this.renderReplay(this.p.replay.owner, this.p.replay.armies); this.view.fit(false); this.draw(); }
        return;
      }
      this.mode = 'plan'; this.draw();
      if (first) requestAnimationFrame(() => { this.home(false); if (this.p.status === 'over' && !this.p.rematch?.out.includes(this.p.me)) { this.view.fit(false); this.openEnd(); } });
      // La partie s'est arrêtée sur un abandon : aucune résolution à regarder avant la fenêtre de fin.
      if (!first && this.p.status === 'over') { this.view.fit(); this.openEnd(); }
      if (this.v.offer) this.askFaction(); else { this.fold(); this.brief(); }
      return;
    }
    // Un abandon rend des régions neutres en plein tour : un peuple peut y perdre des renforts déjà placés.
    if (!this.locked && this.left() < 0) { this.fitBudget(); this.trim(); this.save(); }
    if (this.mode === 'plan') this.draw(); else this.drawHud();
    if (!this.v.offer) this.fold();
  }
  private waiting = false;
  /** Dit au repère « suis-je attendu » si cette partie attend mes ordres. */
  private tellHere() { const p = this.p; if (!this.ses.local && p.view) setHere({ code: p.code, deadline: p.deadline, mine: p.status === 'playing' ? !!p.view.players[p.me]?.alive && !p.seats[p.me].committed : undefined }); }
  private save() { store.set('draft:' + this.p.code, { key: this.turnKey, d: this.draft }); }
  private mine() { return this.v.owner.flatMap((o, t) => (o === this.p.me ? [t] : [])); }
  /** Cadre mes territoires et leurs voisins. */
  private home(animate = true) { this.measure(); const m = this.mine(); this.view.fit(animate, m.length ? m : undefined, 17); }
  private measure() {
    const d = this.dock.getBoundingClientRect(), H = this.hud.getBoundingClientRect(), I = this.ilot.getBoundingClientRect();
    this.view.pad = this.wide ? { top: H.height + 10, bottom: d.height + 34, left: I.right + 10, right: 340 } : innerWidth > innerHeight ? { top: H.height + 4, bottom: d.height + 6, left: I.right + 4, right: 30 } : { top: Math.max(H.height, I.bottom) + 6, bottom: d.height + 6, left: 0, right: 0 };
    this.root.style.setProperty('--dock', d.height + 'px');
  }
  /** J'ai abandonné : je regarde la suite sans brouillard. */
  private get quit() { return !!this.p.seats[this.p.me]?.quit; }
  get locked() { return !!this.v.offer || this.p.seats[this.p.me]?.committed || this.p.status === 'over' || !this.v.players[this.p.me]?.alive; }

  // ---------- Calculs de planification ----------
  private budget() { return this.draft.cards.reduce((a, c) => a + cardArmies(this.p.settings, this.typeOf(c.id)), this.v.income); }
  private left() { return this.budget() - this.draft.deploy.reduce((a, d) => a + d.n, 0); }
  private added(t: number) { return this.draft.deploy.find((d) => d.t === t)?.n ?? 0; }
  /** Armées attendues sur un de mes territoires après renforts, bombes et échanges prévus. */
  private strength(t: number): number {
    const sw = this.draft.cards.find((c) => c.target2 !== undefined && (c.target === t || c.target2 === t));
    const src = sw ? (sw.target === t ? sw.target2! : sw.target!) : t;
    return (this.v.armies[src] ?? 0) + this.added(src) + (this.fed().has(src) ? 1 : 0);
  }
  private feed: { v: unknown; n: number; set: Set<number> } | null = null;
  /** Mes territoires vides que les Appels aux armes prévus vont remplir. */
  private fed(): Set<number> {
    const n = this.planned('appel').length; if (this.feed?.v === this.v && this.feed.n === n) return this.feed.set;
    const armies = this.v.armies.slice(), set = new Set<number>();
    for (let k = 0; k < n; k++) for (const t of called(this.map, this.v.owner, armies, this.p.me)) { armies[t] = 1; set.add(t); }
    this.feed = { v: this.v, n, set }; return set;
  }
  private planned(type: CardType) { return this.draft.cards.filter((c) => this.typeOf(c.id) === type); }
  /** Effectif que les autres verront ici s'il est faux, à cause d'un Leurre ou d'une Embuscade, en place ou prévus ce tour-ci. */
  private shown(t: number): number | null {
    const d = this.draft.cards, sw = d.find((c) => c.target2 !== undefined && (c.target === t || c.target2 === t)), src = sw ? (sw.target === t ? sw.target2! : sw.target!) : t;
    const old = this.v.lures?.find((l) => l.t === src), hide = this.planned('embuscade').some((c) => c.target === src), more = this.planned('leurre').filter((c) => c.target === src).length * LURE_ARMIES;
    return more ? this.strength(t) + more + (hide ? 0 : old?.n ?? 0) : hide || old?.zero ? 0 : old ? this.strength(t) + old.n : null;
  }
  private enemy(t: number) { const a = this.v.armies[t]; if (a === null) return null; return this.draft.cards.some((c) => c.target === t && this.typeOf(c.id) === 'bombe') ? Math.floor(a / 2) : a; }
  private typeOf(id: number) { return this.v.cards.find((k) => k.id === id)?.type; }
  private defRate(t: number) { const o = this.v.owner[t]; const f = o >= 0 ? FACTIONS[this.v.players[o].faction] : null; return walled(this.map, t, f ? (f.oath && this.map.regions[this.map.territories[t].region].members.every((x) => this.v.owner[x] === o) ? f.oath : f.defense) ?? this.p.settings.defense : wildDefenseRate(this.p.settings, this.v.players[this.p.me].faction)); }
  /** Mon attaque contre `t` : elle dépend de mon peuple et de qui tient la région. */
  private attRate(t: number, from: number) { return attackRate(this.p.settings, this.v.players[this.p.me].faction, this.v.owner[t], this.v.crown, this.champion(from)); }
  /** Ce territoire est-il mon mieux garni, une fois les renforts posés ? */
  private champion(t: number) { return !!FACTIONS[this.v.players[this.p.me].faction].champion && this.mine().every((x) => this.strength(x) <= this.strength(t)); }
  private forecast(m: Move, att = this.attRate(m.to, m.from)) { const d = this.enemy(m.to), o = this.v.owner[m.to]; return d === null ? null : { d, ...clash(m.n, d, att, this.defRate(m.to), this.p.settings.guard, o >= 0 ? FACTIONS[this.v.players[o].faction] : null) }; }
  /** Horde : armées qui pourront repartir de t, visée ce tour-ci. `sure` : la prise est prévue et `n` compte les survivants. Sinon `n` est un maximum : à la résolution seuls les survivants repartent, ou personne. */
  private relay(t: number): { n: number; sure: boolean } | null {
    if (this.v.owner[t] === this.p.me || !FACTIONS[this.v.players[this.p.me].faction].twice) return null;
    const into = this.draft.moves.filter((x) => x.to === t && x.n > 0 && this.v.owner[x.from] === this.p.me); if (!into.length) return null;
    for (const m of into) { const f = this.forecast(m); if (f?.captured) return { n: m.n - f.lostA - this.guard, sure: true }; }
    return { n: Math.max(...into.map((m) => m.n)) - this.guard, sure: false };
  }
  /** Armées pouvant recevoir un ordre depuis t (conquête espérée comprise pour la Horde). */
  private movable(t: number): number {
    if (this.v.owner[t] === this.p.me) return this.strength(t) - this.guard - this.glued(t);
    return this.relay(t)?.n ?? 0;
  }
  /** Armées bloquées ici ce tour-ci par le peuple à qui elles ont pris la région. */
  private glued(t: number) { return Math.min(this.v.stuck?.find((x) => x.t === t)?.n ?? 0, this.strength(t)); }
  private get guard() { return guardOf(this.p); }
  private avail(t: number) { return this.movable(t) - this.draft.moves.filter((m) => m.from === t).reduce((a, m) => a + m.n, 0); }
  private todo(): number[] { return this.mine().filter((t) => this.movable(t) > 0 && !this.draft.hold.includes(t) && !this.draft.moves.some((m) => m.from === t && m.n > 0)); }
  /** Après un changement de renforts, aucun ordre ne doit dépasser les armées disponibles. */
  private trim() {
    for (const t of new Set(this.draft.moves.map((m) => m.from))) {
      let over = -this.avail(t);
      for (const m of this.draft.moves.filter((x) => x.from === t).reverse()) { const c = Math.min(over, m.n); if (c > 0) { m.n -= c; over -= c; } }
    }
    this.draft.moves = this.draft.moves.filter((m) => m.n > 0 || m === this.edit); // à 0, l'ordre s'efface dès qu'on passe à autre chose
    if (this.edit && !this.draft.moves.includes(this.edit)) this.edit = null;
  }

  // ---------- Interactions ----------
  private changed() { this.save(); this.draw(); }
  /** Appui long sur une de mes régions : choisir le nombre de renforts au curseur. */
  private hold(t: number) {
    if (this.mode === 'replay' || this.picking || this.locked || this.phase !== 'renforts' || this.v.owner[t] !== this.p.me) return this.tap(t);
    this.region = null; this.tab = null; this.openDeploy(t); this.draw();
  }
  private openDeploy(t: number) { if (this.dep !== t) this.undo = structuredClone(this.draft); this.sel = t; this.edit = null; this.dep = t; }
  private openOrder(m: Move, undo = structuredClone(this.draft)) { this.undo = undo; this.dep = null; this.edit = m; }
  private closeBubble = () => { this.dep = null; this.edit = null; this.trim(); this.changed(); };
  /** OK de la bulle. Si c'était la dernière armée de renfort, on enchaîne sur les ordres. */
  private okBubble = () => {
    const last = this.dep !== null && this.left() <= 0;
    if (!last) this.sel = null; // placement terminé : plus rien de sélectionné, on repart d'une carte nette
    this.closeBubble(); if (last) this.toOrders();
  };
  /** Tous les renforts sont placés : le mode Ordres s'active seul, la région reste choisie et montre ses flèches. */
  private toOrders() { if (this.phase !== 'renforts' || this.left() > 0) return; this.setMode('ordres'); this.calmUntil = performance.now() + 350; }
  /** Un appui de trop, juste après la dernière armée placée, ne doit pas donner d'ordre. */
  private calmUntil = 0;
  /** Annuler : tout revient comme avant l'ouverture de la bulle. */
  private cancelBubble = () => { if (this.undo) this.draft = this.undo; this.undo = null; this.closeBubble(); };
  private tap(t: number | null) {
    if (this.mode === 'replay' || performance.now() < this.calmUntil) return;
    if (this.tab && !this.wide) { this.tab = null; return this.draw(); } // toucher la carte replie le panneau, sans donner d'ordre
    this.region = null;
    if (this.picking) return this.pick(t);
    if (this.phase === 'explorer') { if (t === null) this.links.clear(); else if (!this.links.delete(t)) this.links.add(t); this.sel = t !== null && this.links.has(t) ? t : [...this.links].at(-1) ?? null; this.edit = null; return this.draw(); }
    if (this.locked || t === null) { this.select(t); return this.draw(); }
    if (this.phase === 'renforts') {
      const left = this.left(), open = this.dep === t; if (this.dep !== null && !open && !left) { this.select(t); this.save(); return this.toOrders(); } // toucher ailleurs vaut OK
      if (!open) this.dep = null;
      this.sel = t; this.edit = null;
      if (this.v.owner[t] === this.p.me) {
        if (!open && (left >= BIG_STOCK || (!left && this.added(t)))) this.openDeploy(t);
        if (left > 0) this.setDeploy(t, this.added(t) + 1); else if (this.dep === null) toast('Tous les renforts sont placés');
      }
      this.trim(); this.changed(); if (left > 0 && this.dep === null) this.toOrders(); return;
    }
    // Ordres : source → cible
    const from = this.sel;
    if (from !== null && from !== t && this.movable(from) > 0 && this.map.territories[from].adj.includes(t)) {
      const old = this.draft.moves.find((m) => m.from === from && m.to === t);
      if (old) { if (old !== this.edit) this.openOrder(old); this.trim(); return this.draw(); }
      const undo = structuredClone(this.draft), n = this.avail(from);
      if (n > 0) return this.order({ from, to: t, n }, undo);
      const big = this.draft.moves.filter((m) => m.from === from).sort((x, y) => y.n - x.n)[0];
      if (big && big.n > 1) { const half = big.n >> 1; big.n -= half; toast('Armées partagées entre les deux ordres'); return this.order({ from, to: t, n: half }, undo); }
    }
    this.select(t === from ? null : t); if (this.sel !== null && this.v.owner[t] === this.p.me && this.glued(t) && this.movable(t) <= 0) toast('Armées bloquées ici pour ce tour'); this.draw();
  }
  private select(t: number | null) { this.sel = t; this.edit = null; this.dep = null; this.trim(); }
  /** Les trois modes se changent à tout moment ; la sélection et les ordres déjà donnés sont gardés. */
  private setMode(m: Mode) { this.phase = m; this.edit = null; this.dep = null; this.region = null; this.tab = null; this.picking = null; this.links.clear(); if (m === 'explorer' && this.sel !== null) this.links.add(this.sel); this.trim(); this.draw(); this.hint(); }
  private order(m: Move, undo: Draft) { this.draft.moves.push(m); this.draft.hold = this.draft.hold.filter((t) => t !== m.from); this.openOrder(m, undo); this.trim(); this.changed(); }
  private setDeploy(t: number, n: number) {
    const cur = this.added(t); n = Math.max(0, Math.min(n, cur + this.left()));
    this.draft.deploy = this.draft.deploy.filter((d) => d.t !== t); if (n) this.draft.deploy.push({ t, n });
    this.trim();
  }
  private next = () => {
    const l = this.todo(); if (!l.length) return;
    if (this.phase !== 'ordres') this.phase = 'ordres';
    // La plus proche de la sélection actuelle, pour ne pas faire sauter la carte dans tous les sens.
    const T = this.map.territories, o = this.sel !== null ? T[this.sel] : T[l[0]], rest = l.filter((t) => t !== this.sel);
    const t = rest.sort((a, b) => Math.hypot(T[a].x - o.x, T[a].y - o.y) - Math.hypot(T[b].x - o.x, T[b].y - o.y))[0] ?? l[0];
    this.select(t); this.region = null; this.tab = null; this.draw(); this.measure(); this.view.center(t);
  };
  private holdHere = () => { if (this.sel === null) return; this.draft.hold.push(this.sel); this.save(); if (this.todo().length) this.next(); else { this.select(null); this.draw(); } };
  private showRegion(r: number | null) { this.region = r; this.sel = null; this.edit = null; this.dep = null; if (r !== null) { if (!this.wide) this.tab = null; this.draw(); this.measure(); this.view.fit(true, this.map.regions[r].members); } else this.draw(); }
  private startCard(c: Card) {
    const gain = cardArmies(this.p.settings, c.type); if (-gain > this.left()) return toast(`Il faut ${-gain} renforts pas encore placés pour jouer cette carte`);
    if (CARDS[c.type].pick.length && !this.pickableFor(c, []).size) return toast('Aucun territoire possible pour cette carte');
    if (!CARDS[c.type].pick.length) { this.draft.cards.push({ id: c.id }); toast('Carte jouée : ' + CARDS[c.type].name); if (gain > 0) { this.phase = 'renforts'; } this.tab = null; return this.changed(); }
    this.picking = { card: c, got: [] }; this.tab = null; this.sel = this.edit = this.dep = null; this.draw(); this.view.fit();
  }
  private cancelCard(id: number) { this.draft.cards = this.draft.cards.filter((c) => c.id !== id); this.fitBudget(); this.trim(); this.changed(); }
  /** Retire des renforts, puis des cartes payantes, tant que le total dépasse ce que j'ai. */
  private fitBudget() { while (this.left() < 0) {
    const d = this.draft.deploy.at(-1); if (d) { this.setDeploy(d.t, d.n + Math.max(this.left(), -d.n)); continue; }
    const paid = this.draft.cards.filter((c) => cardArmies(this.p.settings, this.typeOf(c.id)) < 0).pop(); if (!paid) break; this.draft.cards = this.draft.cards.filter((c) => c !== paid); // plus de quoi payer cette carte
  } }
  private pickable() { return this.pickableFor(this.picking!.card, this.picking!.got); }
  private pickableFor(card: Card, got: number[]): Set<number> {
    const own = new Set(this.mine()), aimed = new Set(this.planned(card.type).map((c) => c.target!)), T = this.map.territories;
    if (card.type === 'retard') { this.v.fuses?.forEach((f) => aimed.add(f.t)); return new Set(T.flatMap((_, t) => (aimed.has(t) ? [] : [t]))); }
    if (card.type === 'colons') return new Set(T.flatMap((x, t) => (this.v.owner[t] === UNKNOWN && !aimed.has(t) && !this.v.creeps?.includes(t) && !(this.view.showHills && x.hill) ? [t] : [])));
    if (card.type === 'embuscade') { this.v.lures?.forEach((l) => l.zero && aimed.add(l.t)); aimed.forEach((t) => own.delete(t)); }
    if (card.type === 'bombe') return new Set([...own].flatMap((t) => this.map.territories[t].adj).filter((t) => !own.has(t)));
    got.forEach((t) => own.delete(t)); return own;
  }
  private pick(t: number | null) {
    const k = this.picking!; if (t === null || !this.pickable().has(t)) return toast('Ce territoire ne peut pas être choisi');
    k.got.push(t);
    if (k.got.length === CARDS[k.card.type].pick.length) { this.draft.cards.push({ id: k.card.id, target: k.got[0], ...(k.got[1] !== undefined ? { target2: k.got[1] } : {}) }); this.picking = null; this.trim(); toast('Carte prévue : ' + CARDS[k.card.type].name); return this.changed(); }
    this.draw();
  }
  private key = (e: KeyboardEvent) => {
    if (document.querySelector('.veil, .cine') || (e.target as HTMLElement).matches?.('input[type=text],input[type=password],select')) return;
    if (this.mode === 'replay') { if (e.key === ' ') { e.preventDefault(); this.toggle(); } if (e.key === 'ArrowRight') this.jump(false); if (e.key === 'ArrowLeft') this.jump(true); if (e.key === 'Escape' && !this.waiting) this.skip(); return; }
    const k = e.key.toLowerCase();
    if (this.edit || this.dep !== null) { if (k === 'escape') return this.cancelBubble(); if (k === 'enter' && !(e.target as HTMLElement).closest('button')) return this.okBubble(); }
    if (k === 'escape') { this.picking = null; this.sel = this.edit = this.region = null; this.tab = null; this.draw(); }
    else if (this.locked || e.ctrlKey || e.metaKey || e.altKey) return; // Ctrl+A, Ctrl+Z, Ctrl+R restent au navigateur
    else if (MODES.some((m) => m[4] === k)) this.setMode(MODES.find((m) => m[4] === k)![0]);
    else if (k === 'n' || (k === ' ' && !(e.target as HTMLElement).closest('button'))) { e.preventDefault(); this.next(); }
    else if (k === 'r' && this.phase === 'ordres' && this.sel !== null) this.holdHere();
    else if ((k === 'delete' || k === '0') && this.edit) { this.edit.n = 0; this.trimChains(); this.changed(); }
  };
  /** Un second ordre de la Horde disparaît avec la conquête dont il dépend. */
  private trimChains() { this.draft.moves = this.draft.moves.filter((m) => m === this.edit || this.movable(m.from) > 0); this.trim(); }

  private confirm = () => {
    const l = this.left(), t = this.todo();
    const go = async () => {
      if (this.busy) return; this.busy = true; this.draw();
      try { this.select(null); await this.ses.commit({ cards: this.draft.cards, deploy: this.draft.deploy, moves: this.draft.moves.filter((m) => m.n > 0) }); }
      catch (e) { toast((e as Error).message); }
      this.busy = false; if (this.mode === 'plan') this.draw();
    };
    if (!l && !t.length) return go();
    modal('Valider quand même ?', h('ul', { class: 'plain' }, l > 0 && h('li', {}, `${plural(l, 'armée')} de renfort à placer : non placées, elles sont perdues.`), t.length > 0 && h('li', {}, `${plural(t.length, 'unité')} sans ordre : ${t.slice(0, 4).map((x) => this.tn(x)).join(', ')}${t.length > 4 ? '…' : ''}.`)),
      [{ label: 'Valider le tour', run: go }, { label: l > 0 ? 'Placer les armées' : 'Voir les unités', primary: true, run: () => { if (l > 0) { this.phase = 'renforts'; this.draw(); } else this.next(); } }]);
  };

  // ---------- Rendu ----------
  private timeLeft() {
    const d = this.p.deadline; if (d === null) return this.ses.local ? 'Solo' : 'Sans limite';
    return timeLeft(d);
  }
  /** Petit écran : le mode d'emploi passe une seule fois par mode, puis laisse la place à la carte. */
  private hint() {
    if (this.wide || this.locked || this.mode !== 'plan' || document.querySelector('.veil') || store.get('aide:' + this.phase, false)) return; store.set('aide:' + this.phase, true);
    toast({ renforts: 'Touche tes régions : +1 armée. Appui long : choisir le nombre.', ordres: 'Touche une de tes régions, puis une flèche.', explorer: 'Touche des régions pour voir leurs liens.' }[this.phase]);
  }
  private draw() { if (this.sorting) return; this.drawFlaps(); this.drawHud(); this.drawIlot(); this.drawBag(); this.drawMap(); this.drawDock(); this.drawSide(); this.drawBubble(); this.root.classList.toggle('replaying', this.mode === 'replay'); this.root.classList.toggle('picking', !!this.picking); this.measure(); this.placeBubble(true); }

  private hillOwners: number[] | null = null;
  /** Les territoires de ma mission. Partie finie : ceux du vainqueur, pour comprendre sa victoire. */
  private get goals(): number[] { const v = this.v; return v.missions && v.winBy === 'mission' && this.mode === 'plan' ? v.missions[v.winner!] : v.players[this.p.me]?.alive || this.mode === 'replay' ? v.mission ?? [] : []; }
  private drawHud() {
    const v = this.v, over = this.p.status === 'over', owner = this.hillOwners ?? (this.mode === 'replay' ? this.view.scene?.owner ?? v.owner : v.owner);
    const hills = this.p.settings.mode === 'collines' ? h('div', { class: 'hills', title: `Tenir les trois collines en fin de tour donne la victoire. Chaque colline tenue : ${this.hillCost()} par tour` }, this.map.hills.map((t) => {
      const o = owner[t]; return h('button', { class: 'hillchip ' + (o < 0 ? 'neutral' : 'p' + o), 'aria-label': `${this.tn(t)} : ${this.who(o)}`, onclick: () => { this.view.center(t); if (this.mode === 'plan' && !this.picking) { this.sel = t; this.edit = null; this.dep = null; this.draw(); } } }, icon('hill', 17));
    })) : null;
    const goals = this.goals, mine = v.winBy === 'mission' && goals !== v.mission ? `La mission de ${this.who(v.winner!)}` : 'Ta mission secrète';
    const mission = goals.length ? h('div', { class: 'hills goals', title: `${mine} : tenir ces ${goals.length} territoires à la fin d’un tour donne la victoire` }, goals.map((t) => {
      const o = owner[t], me = o === this.p.me; return h('button', { class: 'hillchip ' + (o < 0 ? 'neutral' : 'p' + o), title: `${mine} : ${this.tn(t)}`, 'aria-label': `${mine}, ${this.tn(t)} : ${o === UNKNOWN ? 'dans le brouillard' : this.who(o)}`, onclick: () => { this.view.center(t); if (this.mode === 'plan' && !this.picking) { this.sel = t; this.edit = null; this.dep = null; this.region = null; this.draw(); } } }, icon(me ? 'check' : 'cible', 17));
    })) : null;
    this.hud.replaceChildren(...[
      h('div', { class: 'hud-top' }, hills, mission, waitingBtn(), this.ib('menu', 'Menu de la partie', this.menu)),
      this.wide && h('div', { class: 'seats' }, this.withInfo(this.p.seats.map((s, i) => { const f = v.players[i].faction, secret = v.players[i].hush && this.p.settings.factions; return h('div', { class: `seat p${i}${v.players[i].alive ? '' : ' out'}${i === this.p.me ? ' me' : ''}`, title: s.quit ? 'A abandonné' : secret ? 'Son peuple sera révélé à la fin du premier tour' : f !== 'aucun' ? FACTIONS[f].name + ' : ' + FACTIONS[f].desc : undefined },
        crest(s, 24), !secret && f !== 'aucun' && folkArt(f, 26), h('span', { class: 'seat-nom' }, i === this.p.me ? 'Toi' : s.name, secret ? h('small', {}, 'Peuple secret') : f !== 'aucun' && h('small', {}, FACTIONS[f].name)), v.crown?.includes(i) && h('span', { class: 'lead', role: 'img', 'aria-label': 'ton attaque est plus forte contre lui', title: 'Ton attaque est plus forte contre lui' }, icon('hill', 14)), v.players[i].potato && h('span', { class: 'lead', role: 'img', 'aria-label': 'a la Patate chaude', title: 'A la Patate chaude' }, icon('patate', 15)), v.players[i].alive ? (over || this.ses.local ? null : s.committed ? h('span', { class: 'done', role: 'img', 'aria-label': 'a validé', title: 'A validé son tour' }, icon('check', 14)) : h('span', { class: 'wait', role: 'img', 'aria-label': 'n’a pas encore validé', title: 'On attend ses ordres' }, icon('hourglass', 15))) : icon('close', 13)); })))].filter((x) => !!x));
  }
  /** Le (i) reste collé au dernier joueur, même quand la liste passe à la ligne. Sans peuples, il n'aurait rien à dire. */
  private withInfo(seats: HTMLElement[]) { const b = this.infoBtn(); return b ? [...seats.slice(0, -1), h('div', { class: 'seat-end' }, seats.at(-1)!, b)] : seats; }
  private infoBtn() { return this.p.settings.factions && h('button', { class: 'info', 'aria-label': 'Joueurs, peuples et pouvoirs', title: 'Joueurs, peuples et pouvoirs', onclick: this.forces }, icon('info', 18)); }
  /** Tous les joueurs, leur peuple et son pouvoir. Ne montre que ce que le serveur dit de chacun : secret du premier tour et déguisements compris. */
  private forces = () => {
    const v = this.v;
    modal('Forces en présence', h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Chaque pouvoir s’adresse au joueur qui le possède : « tu », c’est lui.'),
      h('ul', { class: 'forces' }, this.p.seats.map((s, i) => {
        const pl = v.players[i], me = i === this.p.me, f = pl.faction, tags = [s.quit ? 'A abandonné' : !pl.alive && 'Éliminé', !me && this.queenAt(i), pl.potato && 'A la Patate chaude', v.crown?.includes(i) && 'Ton attaque est plus forte contre lui'].filter((x) => !!x);
        return h('li', { class: `p${i}${pl.alive ? '' : ' out'}` }, crest(s, 38), h('div', { class: 'grow' }, h('div', { class: 'force' }, h('strong', {}, me ? `${s.name} (toi)` : s.name), !pl.hush && f !== 'aucun' && h('span', {}, folkArt(f, 28), h('b', {}, FACTIONS[f].name))),
          me && v.offer ? h('p', {}, 'Tu n’as pas encore choisi ton peuple.') : pl.hush ? h('p', {}, 'Peuple secret, révélé à la fin du premier tour.') : [h('p', {}, FACTIONS[f].desc), me && this.folkNow() && h('p', { class: 'now' }, this.folkNow())],
          tags.length > 0 && h('p', { class: 'now' }, tags.join(' · '))));
      }))));
  };
  /** L'îlot : toujours en haut à gauche, il dit où on en est et porte les commandes du moment. */
  private drawIlot() {
    const v = this.v, over = this.p.status === 'over', replay = this.mode === 'replay', b = this.budget(), used = b - this.left(), kids: any[] = [];
    const big = (label: string, ic: string, run: () => void, cls = 'go', off = false) => h('button', { class: 'commit ' + cls, disabled: off, onclick: run }, icon(ic, 19), label);
    const small = (label: string, run: () => void, kid: Node | string, on = false) => h('button', { class: on ? 'on' : '', 'aria-label': label, title: label, onclick: run }, kid);
    /** Le mot sur grand écran, l'icône sur petit écran. */
    const two = (label: string, ic: string) => h('span', {}, h('span', { class: 'mot' }, label), h('span', { class: 'mini-ic' }, icon(ic, 19)));
    if (replay && this.waiting) kids.push(big('Voir', 'play', () => this.replay()), h('button', { class: 'skip', onclick: () => { this.waiting = false; this.finish(); } }, 'Passer'));
    else if (replay) kids.push(
      h('div', { class: 'trio' }, small('Action précédente', () => this.jump(true), icon('prev', 22)), small(this.rp.playing ? 'Pause' : 'Lecture', () => this.toggle(), icon(this.rp.playing ? 'pause' : 'play', 24), true), small('Action suivante', () => this.jump(false), icon('step', 22))),
      h('div', { class: 'pair rp' }, h('div', { class: 'duo' }, small('Vitesse', () => { this.rp.speed = this.rp.speed === 1 ? 2 : this.rp.speed === 2 ? 4 : 1; store.set('speed', this.rp.speed); this.drawIlot(); }, '×' + this.rp.speed), small('Afficher tous les ordres à la fois', () => this.showAll(!this.rp.all), two('Tout voir', 'eclaireur'), this.rp.all)),
        h('button', { class: 'skip', 'aria-label': 'Passer la résolution', onclick: () => this.skip() }, two('Passer', 'skip'))));
    else if (over) kids.push(...(this.p.film ? [big('Revoir', 'play', this.watchFilm)] : []), big('Accueil', 'back', this.leave, this.p.film ? 'undo' : 'go'));
    else if (v.offer) kids.push(big('Ton peuple', 'hill', this.askFaction));
    else if (this.locked) kids.push(v.players[this.p.me].alive ? [h('p', { class: 'state' }, h('span', { class: 'wait' }, icon('hourglass', 18)), 'Validé'), big('Modifier', 'back', async () => { try { await this.ses.uncommit(); } catch (e) { toast((e as Error).message); } }, 'undo', this.busy)] : h('p', { class: 'state' }, this.quit ? 'Spectateur' : 'Éliminé'));
    else kids.push(
      h('div', { class: 'trio modes', role: 'group', 'aria-label': 'Mode' }, MODES.map(([m, label, ic, gl, cle]) => h('button', { class: m + (this.phase === m ? ' on' : ''), 'aria-pressed': String(this.phase === m), 'aria-label': label, title: `${label} (touche ${cle.toUpperCase()})`, onclick: () => this.setMode(m) }, glyph(gl, ic, 23)))),
      h('div', { class: 'pair' }, h('button', { class: 'placed' + (used < b ? ' todo' : ''), title: 'Armées de renfort placées ce tour', onclick: () => this.setMode('renforts') }, h('b', {}, `${used} / ${b}`), h('span', { class: 'mot' }, b > 1 ? 'placées' : 'placée')),
        big('Valider', 'check', this.confirm, 'go', this.busy || !!this.picking)));
    const time = replay || over ? '' : this.timeLeft();
    this.ilot.replaceChildren(h('div', { class: 'head' }, this.ib('back', 'Quitter vers l’accueil', this.leave, 'sm'), h('div', { class: 'turn' }, h('strong', {}, `Tour ${replay ? this.p.replay!.turn : v.turn}`), h('span', { class: 'clock' }, replay ? (this.wide ? 'Résolution' : '') : over ? 'Terminée' : time))), ...kids.flat());
  }
  /** Cartes en main, sans celles déjà jouées ce tour. */
  private hand() { return this.v.cards.length - this.draft.cards.length; }
  private drawBag() {
    const n = this.hand(), label = `Tes cartes (${n})`;
    this.bag.hidden = this.mode !== 'plan' || !!this.picking || this.p.status === 'over'; if (this.bag.hidden) return;
    this.bag.setAttribute('aria-label', label); if (this.wide) this.bag.removeAttribute('aria-expanded'); else this.bag.setAttribute('aria-expanded', String(this.tab === 'cartes')); this.bag.title = label;
    if (!this.bag.firstChild) this.bag.append(art('besace', 'bag', 34));
    this.bag.querySelector('em')?.remove(); if (n > 0) this.bag.append(h('em', {}, n));
  }
  // ---------- Premier tour : choix du peuple ----------
  private folk: HTMLElement | null = null;
  private fold() { this.folk?.remove(); this.folk = null; }
  private askFaction = () => {
    const offer = this.v.offer; if (!offer || this.folk) return; let got: FactionId | null = null;
    const ok = h('button', { class: 'btn primary big', disabled: true, onclick: async () => {
      if (!got || this.busy) return; this.busy = true; ok.disabled = true;
      try { await this.ses.choose(got); } catch (e) { toast((e as Error).message); ok.disabled = false; }
      this.busy = false; if (!this.v.offer) { this.fold(); this.draw(); this.hint(); this.brief(); }
    } }, 'Choisir ce peuple');
    const cards = offer.map((f) => h('button', { class: 'folk', 'aria-pressed': 'false', onclick: () => {
      got = f; ok.disabled = false; cards.forEach((c, i) => { const on = offer[i] === f; c.classList.toggle('on', on); c.setAttribute('aria-pressed', String(on)); });
    } }, folkArt(f, 72), h('strong', {}, FACTIONS[f].name), h('small', {}, powerArt(f), h('span', {}, FACTIONS[f].desc)), FACTIONS[f].lore && h('em', {}, FACTIONS[f].lore)));
    this.folk = h('div', { class: 'veil' }, h('div', { class: 'modal folks', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Choisis ton peuple' }, h('h2', {}, 'Choisis ton peuple'),
      h('p', {}, 'Pour toute la partie. Tes adversaires le découvriront à la fin du premier tour.'), h('div', { class: 'folk-list' }, cards), ok, h('button', { class: 'btn', onclick: () => this.fold() }, 'Voir la carte d’abord')));
    document.body.append(this.folk); cards[0].focus({ preventScroll: true });
  };
  /** Annonce la mission à la première ouverture de la partie ; le menu la remontre à la demande. */
  private brief(again = false) {
    const m = this.v.mission, k = 'mission:' + this.p.code; if (!m || this.p.status === 'over' || (!again && (store.get(k, false) || !this.v.players[this.p.me]?.alive))) return;
    store.set(k, true); const got = m.filter((t) => this.v.owner[t] === this.p.me).length;
    modal('Ta mission secrète', h('div', { class: 'stack center' }, modeArt('mission', 72), h('p', {}, `Tiens ces ${m.length} territoires à la fin d’un même tour et tu gagnes. Toi seul les connais.`),
      h('div', { class: 'targets' }, m.map((t) => h('div', { class: 'end-pt' }, this.view.thumb(t), h('strong', {}, this.tn(t))))), again && h('p', { class: 'note' }, `${got} sur ${m.length} pour l’instant.`)),
    [{ label: 'Voir sur la carte', primary: true, run: () => { this.measure(); this.view.fit(true, [...m, ...this.mine()]); this.hint(); } }]);
  }
  /** Ce que mon abandon va provoquer, avant de confirmer. */
  private givingUp() {
    const rest = this.v.players.flatMap((x, i) => (x.alive && i !== this.p.me ? [i] : []));
    return rest.length === 1 ? `La partie s’arrête et ${this.who(rest[0])} l’emporte.` : 'Tes territoires redeviennent neutres, avec leurs armées. Tu restes spectateur, sans brouillard de guerre, mais tu ne pourras pas rejouer.';
  }
  private resign = async () => {
    const k = 'seen:' + this.p.code, seen = store.get(k, 0);
    try {
      if (this.ses.local) { await this.ses.resign(); return this.leave(); }
      store.set(k, 1e9); await this.ses.resign(); // partie finie : droit à la fenêtre de fin, sans résolution à regarder
      if (this.p.status === 'over') { if (!this.end) this.openEnd(); return; }
      store.set(k, seen); this.turnKey = ''; this.sync(); toast('Tu es spectateur : tu vois toute la carte');
    } catch (e) { store.set(k, seen); toast((e as Error).message); }
  };
  private menu = () => {
    const p = this.p, list = [
      !this.wide && h('button', { class: 'btn', onclick: () => { document.querySelector('.veil')?.remove(); this.view.fit(); } }, icon('fit'), 'Voir toute la carte'),
      this.v.mission && p.status === 'playing' && this.v.players[p.me]?.alive && h('button', { class: 'btn', onclick: () => { document.querySelector('.veil')?.remove(); this.brief(true); } }, icon('cible'), 'Ma mission secrète'),
      p.replay && this.mode === 'plan' && h('button', { class: 'btn', onclick: () => { document.querySelector('.veil')?.remove(); this.replay(); } }, icon('play'), `Revoir le tour ${p.replay.turn}`),
      h('button', { class: 'btn', onclick: () => { document.querySelector('.veil')?.remove(); rules(p); } }, icon('log'), 'Règles'),
      h('button', { class: 'btn', onclick: () => { document.querySelector('.veil')?.remove(); motion.set(!motion.calm); toast(motion.calm ? 'Animations réduites' : 'Animations activées'); this.draw(); } }, icon('step'), motion.calm ? 'Activer les animations' : 'Réduire les animations'),
      !this.ses.local && h('button', { class: 'btn', onclick: () => shareGame(p.code) }, icon('share'), 'Copier le lien de la partie'),
      p.status === 'playing' && this.v.players[p.me]?.alive && h('button', { class: 'btn danger', onclick: () => { document.querySelector('.veil')?.remove(); modal('Abandonner la partie ?', this.ses.local ? 'Cette partie solo sera effacée.' : this.givingUp(), [{ label: 'Abandonner', run: this.resign }, { label: 'Continuer à jouer', primary: true }]); } }, icon('close'), 'Abandonner')];
    modal('Partie ' + (this.ses.local ? 'solo' : p.code), h('div', { class: 'stack' }, list));
  };

  private drawMap() {
    if (this.mode === 'replay') return;
    const v = this.v, d = this.draft, plan = !this.locked || this.p.seats[this.p.me]?.committed;
    const armies = v.armies.slice(), added = new Map<number, number>();
    if (plan) { for (const t of this.mine()) armies[t] = this.strength(t); for (const x of d.deploy) added.set(x.t, x.n); }
    const kind = (to: number) => (v.owner[to] === this.p.me || this.relay(to)?.sure ? 'transfert' : 'attaque') as Arrow['kind'], sel = this.sel;
    const arrows: Arrow[] = this.phase === 'explorer' ? [] : d.moves.map((m) => ({ from: m.from, to: m.to, n: m.n, active: m === this.edit, kind: v.owner[m.to] === this.p.me ? 'transfert' : 'attaque' }));
    let targets: Set<number> | undefined;
    if (this.picking) targets = this.pickable();
    else if (!this.locked && this.phase === 'ordres' && sel !== null && this.movable(sel) > 0) {
      targets = new Set(this.map.territories[sel].adj);
      if (!this.edit) for (const t of targets) if (!d.moves.some((m) => m.from === sel && m.to === t)) arrows.unshift({ from: sel, to: t, n: null, kind: kind(t) });
    }
    const fake = new Map<number, number>(); if (plan) for (const t of this.mine()) { const n = this.shown(t); if (n !== null) fake.set(t, n); }
    const fuses = new Map(v.fuses?.map((f) => [f.t, f.until - v.turn + 1])); if (plan) for (const c of this.planned('retard')) fuses.set(c.target!, FUSE_TURNS + 1);
    this.view.render({ owner: v.owner, armies, me: this.p.me, added, fake, todo: !this.locked && this.phase === 'ordres' ? new Set(this.todo()) : undefined, creeps: new Set(v.creeps), fuses, queens: this.queens(), goals: new Set(this.goals), selected: this.phase === 'explorer' ? this.links : sel !== null ? new Set([sel]) : undefined, targets, arrows, region: this.region, links: this.phase === 'explorer' ? this.links : undefined });
  }

  /** Curseur de la bulle. `mark` : effectif minimal pour prendre la région, surligné comme sur war.app. */
  private slider(val: number, max: number, set: (n: number) => void, live: (n: number) => void, mark = 0) {
    const out = h('output', {}, val), put = (n: number) => set(Math.max(0, Math.min(max, n)));
    const r = h('input', { type: 'range', min: 0, max: Math.max(max, 1), 'aria-label': 'Nombre d’armées', oninput: () => { out.textContent = r.value; live(+r.value); }, onchange: () => put(+r.value) }) as HTMLInputElement; r.value = String(val);
    const step = Math.max(1, Math.ceil(max / 6)), marks = new Set([0, max]); for (let n = step; n <= max - step * 0.7; n += step) if (!mark || Math.abs(n - mark) >= step * 0.7 || n === mark) marks.add(n);
    if (mark > 0 && mark <= max) marks.add(mark);
    return h('div', { class: 'slider' }, h('button', { class: 'ib', 'aria-label': 'Moins', disabled: val <= 0, onclick: () => put(val - 1) }, '−'),
      h('div', { class: 'rail' }, r, h('div', { class: 'ticks' }, [...marks].map((n) => h('button', { class: mark && n === mark ? 'min' : '', title: mark && n === mark ? 'Juste assez pour prendre la région' : undefined, tabindex: -1, style: { left: (max ? (n / max) * 100 : 0) + '%' }, onclick: () => put(n) }, n)))),
      h('button', { class: 'ib', 'aria-label': 'Plus', disabled: val >= max, onclick: () => put(val + 1) }, '+'), out);
  }

  // ---------- Bulle posée sur la carte ----------
  private drawBubble() {
    const show = this.mode === 'plan' && !this.locked && !this.picking && (this.wide || !this.tab), m = show ? this.edit : null, d = show && !m ? this.dep : null, b = this.bubble;
    const key = m ? `o${m.from}>${m.to}` : d !== null ? 'r' + d : ''; b.hidden = !key; if (!key) { this.bubbleKey = ''; return; }
    const kids: Node[] = [], buttons = (ok: string) => h('div', { class: 'row' }, h('button', { class: 'btn small cancel', onclick: this.cancelBubble }, 'Annuler'), h('button', { class: 'btn small primary grow', onclick: this.okBubble }, ok));
    const side = (t: number, n: string) => h('div', { class: 'end-pt' }, this.view.thumb(t), h('strong', {}, this.tn(t)), h('span', {}, n));
    if (m) {
      const chain = this.relay(m.from), max = m.n + this.avail(m.from), e = this.enemy(m.to), own = this.v.owner[m.to] === this.p.me, has = (n: number | null) => (n === null ? 'effectif inconnu' : plural(n, 'armée'));
      let min = 0; if (e !== null && !own) { min = 1; while (min <= max && !this.forecast({ ...m, n: min })?.captured) min++; }
      const fore = h('p', {}), tell = (n: number) => { const f = this.foreText({ ...m, n }); fore.className = 'fore ' + f[0]; fore.textContent = f[1]; }; tell(m.n);
      kids.push(h('div', { class: 'duel ' + (own ? 'blue' : 'red') }, side(m.from, chain ? `${plural(chain.n, 'survivant')} ${chain.sure ? 'en vue' : 'au plus'}` : has(this.strength(m.from))), icon('arrow', 44), side(m.to, has(own ? this.strength(m.to) : e))),
        this.slider(m.n, max, (n) => { m.n = n; this.trimChains(); this.changed(); }, (n) => { tell(n); m.n = n; this.drawMap(); }, min > 1 || e === 0 ? min : 0), fore, ...(chain ? [h('p', { class: 'fore mid' }, `Ne part que si tu prends ${this.tn(m.from)}, avec les survivants.`)] : []), ...(this.reveals(m.to) ? [h('p', { class: 'fore mid' }, 'Cette attaque fera tomber ton déguisement.')] : []), buttons('OK'));
    } else {
      const n = this.added(d!), max = n + this.left(), rest = h('p', {}), tell = (x: number) => { rest.textContent = `${plural((this.v.armies[d!] ?? 0) + x, 'armée')} sur place, ${max - x} encore à placer`; }; tell(n);
      kids.push(h('strong', { class: 'title' }, `Renforcer ${this.tn(d!)}`), this.slider(n, max, (x) => { this.setDeploy(d!, x); this.changed(); }, tell), rest, buttons('OK'));
    }
    const refocus = b.contains(document.activeElement) && document.activeElement?.matches('input');
    b.replaceChildren(...kids, h('i', { class: 'tail' })); if ((this.wide && key !== this.bubbleKey) || refocus) b.querySelector('input')?.focus({ preventScroll: true });
  }
  /** La bulle suit la carte. À l'ouverture, la carte se décale s'il manque de la place à côté des régions concernées. */
  private placeBubble(drawn: boolean) {
    const b = this.bubble; if (b.hidden) return;
    const ids = this.edit ? [this.edit.from, this.edit.to] : this.dep !== null ? [this.dep] : []; if (!ids.length) return;
    const key = this.edit ? `o${ids[0]}>${ids[1]}` : 'r' + ids[0], open = drawn && key !== this.bubbleKey, P = ids.map((t) => this.view.at(t)), pad = this.view.pad;
    const W = this.root.clientWidth, H = this.root.clientHeight, w = b.offsetWidth, hh = b.offsetHeight, gap = 36, x0 = pad.left + 8, x1 = W - pad.right - 8, y0 = pad.top, y1 = H - pad.bottom;
    const top = Math.min(...P.map((p) => p[1])) - gap, bot = Math.max(...P.map((p) => p[1])) + gap, mid = P.reduce((a, p) => a + p[0], 0) / P.length;
    if (open) { this.bubbleKey = key; this.bubbleUp = top - y0 >= hh || top - y0 > y1 - bot; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); }
    const y = this.bubbleUp ? top - hh : bot, lim = (v: number, a: number, z: number) => Math.max(a, Math.min(Math.max(a, z), v));
    if (open) {
      const dy = this.bubbleUp ? Math.max(0, y0 - y) : Math.min(0, y1 - hh - y), l = Math.min(...P.map((p) => p[0])) - 30, r = Math.max(...P.map((p) => p[0])) + 30, dx = l < x0 ? x0 - l : r > x1 ? x1 - r : 0;
      if (Math.abs(dy) > 3 || Math.abs(dx) > 3) this.view.nudge(dx, dy);
    }
    const x = lim(mid - w / 2, x0, x1 - w), yy = lim(y, y0, y1 - hh); b.style.transform = `translate(${Math.round(x)}px, ${Math.round(yy)}px)`;
    const aim = P.at(-1)!; b.style.setProperty('--tail', lim(aim[0] - x, 22, w - 22) + 'px'); b.classList.toggle('up', this.bubbleUp); b.classList.toggle('loose', Math.abs(yy - y) > 12);
  }
  /** Attaquer `t` révélerait-il mes territoires déguisés ? */
  private reveals(t: number) { return !!this.v.disguised && this.v.owner[t] !== this.p.me && (this.v.owner[t] >= 0 || (this.p.settings.mode === 'collines' && this.map.territories[t].hill)); }
  /** Les Reines encore debout. */
  private queens() { return new Set(this.v.players.flatMap((p) => (p.queen !== undefined && p.queen >= 0 ? [p.queen] : []))); }
  /** Où se trouve la Reine d'un joueur : tout le monde le sait. */
  private queenAt(p: number) { const t = this.v.players[p].queen; return t === undefined ? null : t < 0 ? 'Reine tombée' : `Reine à ${this.tn(t)}`; }
  /** Ce que mon peuple sait ou subit en ce moment, en une ligne. */
  private folkNow(): string | null {
    const v = this.v, f = FACTIONS[v.players[this.p.me].faction];
    if (v.disguised) return 'Déguisé : les autres te prennent pour des neutres.';
    if (f.disguise) return 'Démasqué : tout le monde te reconnaît.';
    if (f.regicide) return v.crown?.length ? `En tête, à abattre : ${v.crown.map((p) => this.who(p)).join(', ')}.` : 'Tu es en tête : pas de bonus d’attaque.';
    if (f.duel) return v.crown?.length ? `Plus nombreux que toi, à défier : ${v.crown.map((p) => this.who(p)).join(', ')}.` : 'Personne n’a plus d’armées que toi : pas de bonus d’attaque.';
    if (f.champion) return `Ton champion : ${this.mine().filter((t) => this.champion(t)).map((t) => this.tn(t)).join(', ')}.`;
    if (f.queen) return this.queenAt(this.p.me) ?? 'Ta Reine choisira ton territoire le mieux gardé à la fin de ce tour.';
    if (f.pilgrim) { const n = this.map.regions.filter((R) => R.members.some((t) => v.owner[t] === this.p.me)).length; return `Un pied dans ${plural(n, 'zone')} : +${Math.floor(n * f.pilgrim + 1e-9)}.`; }
    if (f.feast) return `${plural(v.gains ?? 0, 'combat')} entre les autres au dernier tour : +${v.gains ?? 0}.`;
    if (f.small) { const n = this.mine().length; return n < f.small.under ? `${plural(n, 'territoire')} : tu gardes tes +${f.small.income}.` : `${plural(n, 'territoire')} : plus de bonus à partir de ${f.small.under}.`; }
    if (f.guild) { const left = f.guild - ((v.zones ?? 0) % f.guild); return `${plural(v.zones ?? 0, 'zone complétée', 'zones complétées')} : encore ${left} avant le prochain coffre.`; }
    if (f.grudge) return `${plural(v.gains ?? 0, 'territoire perdu', 'territoires perdus')} au dernier tour : +${Math.floor((v.gains ?? 0) * f.grudge)}.`;
    if (f.peace) return v.gains ? 'Tu as attaqué un joueur au dernier tour : pas de bonus.' : `Tu n’as attaqué aucun joueur : +${f.peace}.`;
    if (f.plunder) return `${plural(v.gains ?? 0, 'joueur pillé', 'joueurs pillés')} au dernier tour : +${(v.gains ?? 0) * f.plunder}.`;
    if (f.gore) return `${plural(v.gains ?? 0, 'armée ennemie tuée', 'armées ennemies tuées')} au dernier tour : +${Math.floor((v.gains ?? 0) / f.gore)}.`;
    if (f.grove) { const n = this.map.territories.filter((x, t) => v.owner[t] === NEUTRAL && x.adj.some((a) => v.owner[a] === this.p.me)).length; return `${plural(n, 'neutre voisin', 'neutres voisins')} : +${Math.floor(n / f.grove)}.`; }
    if (f.rebirth) return v.players[this.p.me].reborn ? 'Tu es déjà revenu une fois.' : 'Il te reste une renaissance.';
    return null;
  }
  private foreText(m: Move): [string, string] {
    if (!m.n) return ['mid', 'À 0, l’ordre est annulé'];
    const f = this.forecast(m), o = this.v.owner[m.to];
    if (o === this.p.me) return ['ok', `Transfert de ${plural(m.n, 'armée')}`];
    if (!f) return ['mid', 'Effectif ennemi inconnu : issue incertaine'];
    const tail = o >= 0 ? ' s’il ne bouge pas' : '', dice = FACTIONS[this.v.players[this.p.me].faction].dice;
    if (dice && !f.captured && this.forecast(m, dice[1])!.captured) return ['mid', 'Prise au hasard : tout dépend du tirage'];
    return f.captured ? ['ok', `Prise, ${plural(f.lostA, 'perte')}, ${plural(m.n - f.lostA, 'survivant')}${this.v.creeps?.includes(m.to) ? ' et un coffre' : ''}${o >= 0 && FACTIONS[this.v.players[o].faction].curse ? ', −1 renfort au prochain tour' : ''}${tail}`] : ['ko', `Échec${tail} : ${plural(f.d - f.lostD, 'défenseur restant', 'défenseurs restants')}, ${plural(f.lostA, 'perte')}`];
  }

  // ---------- Petit écran : languettes ----------
  private toggleTab(t: Tab) { document.querySelector('.toast')?.classList.remove('on'); this.tab = this.tab === t ? null : t; if (t === 'zones' || t === 'cartes' || t === 'journal') this.low = t; this.region = null; this.draw(); }
  private drawFlaps() {
    const v = this.v, plan = this.mode === 'plan', small = !this.wide, over = this.p.status === 'over';
    const fill = (el: HTMLElement, tab: Tab, on: boolean, label: string, ic: Node, n: number, body: () => any[]) => {
      el.hidden = !on; if (!on) return el.replaceChildren();
      const open = this.tab === tab, fresh = open && !el.classList.contains('open'), y = el.querySelector('.flap-body')?.scrollTop ?? 0; el.classList.toggle('open', open);
      el.replaceChildren(h('button', { class: 'lang', 'aria-expanded': String(open), 'aria-label': label + (n ? ` (${n})` : ''), onclick: () => this.toggleTab(tab) }, ic, n > 0 && h('em', {}, n), icon(open ? 'right' : 'back', 15)), ...(open ? [h('div', { class: 'flap-body' + (fresh ? ' fresh' : '') }, body())] : []));
      if (open) el.querySelector('.flap-body')!.scrollTop = y;
    };
    fill(this.flapO, 'ordres', small && plan && !this.picking && !over, 'Ordres donnés', glyph('epees', 'list', 21), this.draft.moves.length, () => [h('h2', {}, 'Ordres'), this.first(), this.panel('ordres')]);
    const wait = this.ses.local || over ? 0 : this.p.seats.filter((s, i) => !s.committed && v.players[i].alive).length;
    fill(this.flapJ, 'joueurs', small, wait ? 'Joueurs, en attente de' : 'Joueurs', glyph('ecu', 'user', 21), wait, () => [this.p.settings.factions && h('div', { class: 'jl-top' }, h('h2', {}, 'Joueurs'), this.infoBtn()), h('ul', { class: 'jl' }, this.p.seats.map((s, i) => {
      const f = v.players[i].faction, st = s.quit ? ['close', 'Parti'] : !v.players[i].alive ? ['close', 'Éliminé'] : over ? (v.winner === i ? ['hill', 'Gagnant'] : ['', '']) : this.ses.local ? ['', s.bot ? 'IA' : ''] : s.committed ? ['check', 'Validé'] : ['hourglass', 'Réfléchit'];
      return h('li', { class: `p${i}${v.players[i].alive ? '' : ' out'}` }, crest(s, 28), f !== 'aucun' && !v.players[i].hush && folkArt(f, 28), h('span', { class: 'grow' }, i === this.p.me ? 'Toi' : s.name, v.players[i].hush && this.p.settings.factions ? h('small', {}, 'Peuple secret') : f !== 'aucun' && h('small', {}, FACTIONS[f].name), i === this.p.me ? this.folkNow() && h('small', {}, this.folkNow()) : this.queenAt(i) && h('small', {}, this.queenAt(i))), v.crown?.includes(i) && h('span', { class: 'lead', role: 'img', 'aria-label': 'ton attaque est plus forte contre lui' }, icon('hill', 15)), h('span', { class: 'st ' + st[0] }, st[1], st[0] && icon(st[0], 15)));
    }))]);
  }
  /** Ce qui se joue avant les déplacements, pour lire tout le tour au même endroit. */
  private first() {
    const l = [...this.draft.deploy.map((d) => `+${d.n} ${this.tn(d.t)}`), ...this.draft.cards.map((c) => this.typeOf(c.id)).filter((t): t is CardType => !!t).map((t) => CARDS[t].name)];
    return l.length > 0 && h('p', { class: 'note' }, 'D’abord : ' + l.join(', '));
  }
  /** Poignée : glisser une ligne au doigt pour changer l'ordre d'exécution. Au clavier, flèches haut et bas. */
  private grip(m: Move) {
    const put = (to: number) => { const a = this.draft.moves, i = a.indexOf(m); if (i < 0 || to < 0 || to >= a.length || to === i) return false; a.splice(i, 1); a.splice(to, 0, m); return true; };
    const g: HTMLElement = h('button', { class: 'grip', 'aria-label': 'Déplacer cet ordre', onkeydown: (e: KeyboardEvent) => {
      const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0; if (!d) return; e.preventDefault(); e.stopPropagation();
      if (put(this.draft.moves.indexOf(m) + d)) { this.changed(); this.flapO.querySelectorAll<HTMLElement>('.grip')[this.draft.moves.indexOf(m)]?.focus(); }
    }, onpointerdown: (e: PointerEvent) => {
      if (this.sorting || e.button) return; e.preventDefault(); g.setPointerCapture(e.pointerId); navigator.vibrate?.(8);
      const li = g.closest('li')!, ol = li.parentElement!, all = [...ol.children] as HTMLElement[], i = all.indexOf(li), box = ol.closest<HTMLElement>('.flap-body')!, step = all.length > 1 ? all[1].offsetTop - all[0].offsetTop : li.offsetHeight, y0 = e.clientY, s0 = box.scrollTop;
      let y = y0, to = i, raf = 0; this.sorting = true; ol.classList.add('sorting'); li.classList.add('held');
      const lay = () => {
        const r = box.getBoundingClientRect(); box.scrollTop += y < r.top + 30 ? -6 : y > r.bottom - 30 ? 6 : 0;
        const dy = Math.max(-i * step, Math.min((all.length - 1 - i) * step, y - y0 + box.scrollTop - s0)); to = Math.round(i + dy / step);
        all.forEach((el, k) => { el.style.transform = k === i ? `translateY(${dy}px)` : k > i && k <= to ? `translateY(${-step}px)` : k < i && k >= to ? `translateY(${step}px)` : ''; });
        raf = requestAnimationFrame(lay);
      };
      const end = (ok: boolean) => { cancelAnimationFrame(raf); g.onpointermove = g.onpointerup = g.onpointercancel = null; this.sorting = false; if (ok && put(to)) this.changed(); else this.draw(); };
      g.onpointermove = (q) => { y = q.clientY; }; g.onpointerup = (q) => { y = q.clientY; cancelAnimationFrame(raf); lay(); end(true); }; g.onpointercancel = () => end(false); lay();
    } }, icon('grip', 20));
    return g;
  }
  /** Bas de l'écran : presque rien. Une ligne seulement quand la sélection a quelque chose à dire, puis la languette du menu. */
  private drawSmallDock() {
    const v = this.v, sel = this.sel, free = !this.locked && !this.picking, low = this.tab && this.tab !== 'ordres' && this.tab !== 'joueurs' ? this.tab : null; let line: any = null;
    if (this.picking) line = h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, CARDS[this.picking.card.type].name), h('p', {}, CARDS[this.picking.card.type].pick[this.picking.got.length])), h('button', { class: 'btn small', onclick: () => { this.picking = null; this.draw(); } }, 'Annuler'));
    else if (this.p.status === 'over') line = h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, this.verdict()), h('p', {}, rematchLine(this.p, this.ses.local).text)), this.rematchBtn('small'));
    else if (free && !this.tab) {
      if (this.region !== null) line = this.regionLine(this.region);
      else if (this.phase === 'explorer') line = sel !== null && this.exploreDock();
      else if (sel !== null && this.edit === null && this.dep === null) line = this.phase === 'ordres' ? this.orderDock(sel)[0] : v.owner[sel] !== this.p.me && this.info(sel);
    }
    const todo = free ? this.todo().length : 0, cards = this.hand();
    const foot = h('div', { class: 'foot-bar' }, h('span', {}, todo > 0 && !low && h('button', { class: 'btn primary next', 'aria-label': `Prochaine unité sans ordre (${todo})`, title: 'Prochaine unité sans ordre', onclick: this.next }, icon('next', 17), h('em', {}, todo))),
      !this.picking && h('button', { class: 'lang low', 'aria-expanded': String(!!low), 'aria-label': 'Zones, cartes et journal', onclick: () => this.toggleTab(low ?? this.low) }, h('span', {}, 'Menu'), cards > 0 && h('em', {}, cards), icon(low ? 'down' : 'up', 15)));
    this.dock.replaceChildren(...[line && h('div', { class: 'strip' }, line), foot, low && h('div', { class: 'low-body' }, h('div', { class: 'tabs' }, this.tabBtn('zones', 'Zones'), this.tabBtn('cartes', 'Cartes', cards), this.tabBtn('journal', 'Journal')), h('div', { class: 'sheet' }, this.panel(low)))].filter((x) => !!x) as Node[]);
  }

  private drawDock() {
    if (!this.wide) return this.mode === 'replay' ? this.dock.replaceChildren() : this.drawSmallDock();
    const v = this.v, L = this.locked, kids: any[] = [], sel = this.sel;
    if (this.mode === 'replay') return this.drawReplayDock();
    if (this.picking) {
      const c = CARDS[this.picking.card.type];
      kids.push(h('div', { class: 'line' }, cardArt(this.picking.card.type), h('div', { class: 'grow' }, h('strong', {}, c.name), h('p', {}, c.pick[this.picking.got.length])), h('button', { class: 'btn', onclick: () => { this.picking = null; this.draw(); } }, 'Annuler')));
    } else if (this.p.status === 'over') {
      kids.push(h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', { class: 'big' }, this.verdict()), h('p', {}, rematchLine(this.p, this.ses.local).text)), h('button', { class: 'btn', onclick: this.leave }, 'Accueil'), this.rematchBtn()));
    } else if (v.offer) {
      kids.push(h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, 'Choisis ton peuple'), h('p', {}, 'Tu pourras ensuite donner tes ordres.'))));
    } else if (L) {
      const wait = this.p.seats.filter((s, i) => !s.committed && v.players[i].alive).map((s) => s.name), alive = v.players[this.p.me].alive;
      kids.push(h('div', { class: 'line' }, wait.length > 0 && h('span', { class: 'wait' }, icon('hourglass', 30)), h('div', { class: 'grow' }, h('strong', {}, alive ? 'Tour validé' : `Tu ${this.quit ? 'as abandonné' : 'es éliminé'}, mais tu vois tout`), h('p', {}, wait.length ? 'En attente de ' + wait.join(', ') : 'Résolution en cours…'))));
    } else {
      if (this.region !== null) kids.push(this.regionLine(this.region));
      else if (this.phase === 'explorer') kids.push(this.exploreDock()); else if (this.phase === 'renforts') kids.push(...this.deployDock(sel)); else kids.push(...this.orderDock(sel));
      const todo = this.todo().length;
      if (this.region === null && todo && (this.phase !== 'explorer' || this.sel === null)) (kids[0] as HTMLElement).append(h('button', { class: 'btn primary next', 'aria-label': 'Prochaine unité sans ordre', title: 'Prochaine unité sans ordre (touche N)', onclick: this.next }, icon('next', 18), 'Sans ordre', h('em', {}, todo)));
    }
    this.dock.replaceChildren(...kids.filter(Boolean));
  }
  private exploreDock() {
    if (this.sel === null) return h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, 'Explorer la carte'), h('p', {}, 'Touche des régions pour voir leurs liens, ou un carré de bonus pour voir sa zone.')));
    return h('div', { class: 'line' }, h('div', { class: 'grow' }, this.info(this.sel), this.wide && h('p', {}, 'Voisins : ' + this.map.territories[this.sel].adj.map((t) => this.tn(t)).join(', '))), this.links.size > 1 && h('button', { class: 'btn small', onclick: () => { this.links.clear(); this.sel = null; this.draw(); } }, 'Effacer'));
  }
  private hillCost() { const n = this.p.settings.hillIncome ?? DEFAULTS.hillIncome; return `${n < 0 ? '−' : '+'}${plural(Math.abs(n), 'renfort')}`; }
  /** Ce que voient les autres d'un territoire où j'ai posé un leurre ou une embuscade. */
  private lureSays(t: number) { const l = this.v.lures?.find((x) => x.t === t), left = l ? l.until - this.v.turn + 1 : 0; return this.shown(t) === 0 ? 'les autres le croient vide' : `les autres en voient ${this.shown(t)}${left ? left > 1 ? `, encore ${left} tours` : ', dernier tour' : ''}`; }
  private debt() { const { debt, due } = this.v; return debt ? `Le diable t’a repris ${plural(due!, 'renfort')} ce tour-ci.${debt > due! ? ` Tu lui en dois encore ${debt - due!}.` : ' Ta dette est payée.'}` : ''; }
  private fuseSays(t: number) { const f = this.v.fuses?.find((x) => x.t === t), n = f ? f.until - this.v.turn : 0; return f ? `explose à la fin ${n > 1 ? `du tour ${f.until}` : n ? 'du prochain tour' : 'de ce tour'}` : ''; }
  /** Ce que mes cartes changent à mes renforts, puis ce qui est en place sur la carte. */
  private incomeNotes() {
    const v = this.v, now = v.credit?.filter((c) => c.turn === v.turn) ?? [], potato = v.players[this.p.me].potato;
    return [this.debt(), ...now.map((c) => `${CARDS[c.from].name} : ${c.n} renforts de plus ce tour-ci, déjà comptés.`), potato && `Tu as la Patate chaude : −${potato * POTATO_COST} renforts par tour. Prends un territoire à un joueur pour la lui refiler.`].flatMap((x) => (x ? [h('p', { class: 'note' }, x)] : []));
  }
  private cardNotes() {
    const v = this.v;
    return [...(v.credit ?? []).filter((c) => c.turn > v.turn).map((c) => `${CARDS[c.from].name} : ${c.n} renforts de plus au tour ${c.turn}.`), ...v.players.flatMap((q, i) => (q.potato && i !== this.p.me ? [`${this.who(i)} a la Patate chaude.`] : [])),
      ...(v.lures ?? []).map((l) => `${l.zero ? 'Embuscade' : 'Leurre'} à ${this.tn(l.t)} : ${this.lureSays(l.t)}.`), ...(v.fuses ?? []).map((f) => `Bombe à retardement à ${this.tn(f.t)} : ${this.fuseSays(f.t)}.`)].map((x) => h('p', { class: 'note' }, x));
  }
  private info(t: number) {
    const o = this.v.owner[t], a = this.v.armies[t], { region: r, site } = this.map.territories[t];
    return h('div', { class: 'line' }, o < 0 ? h('i', { class: 'dot neutral' }) : h('span', { class: 'p' + o }, crest(this.p.seats[o], 30)), h('div', { class: 'grow' }, h('strong', {}, this.tn(t)), site && h('p', { class: 'site-does' }, `${site.name} : ${siteShort(site)}`), h('p', {}, `${o === UNKNOWN ? 'Dans le brouillard' : this.who(o)}${o === UNKNOWN ? '' : a === null ? ', effectif inconnu' : ', ' + plural(a, 'armée')}${o === this.p.me && this.glued(t) ? ` dont ${plural(this.glued(t), 'bloquée')} ce tour-ci` : ''}${o === this.p.me && this.shown(t) !== null ? ` (${this.lureSays(t)})` : ''} · ${this.rn(r)} +${this.map.regions[r].value}${this.v.creeps?.includes(t) ? ' · Coffre à prendre' : ''}${this.queens().has(t) ? ' · Reine des Fées' : ''}${this.fuseSays(t) && ` · Bombe : ${this.fuseSays(t)}`}${this.view.showHills && this.map.territories[t].hill ? ' · Colline : ' + this.hillCost() + ' par tour' : ''}${this.goals.includes(t) ? ' · À tenir pour la mission' : ''}`)), siteBtn(this.map, t));
  }
  private deployDock(sel: number | null) {
    const left = this.left(), touch = matchMedia('(pointer: coarse)').matches;
    if (sel !== null && this.v.owner[sel] !== this.p.me) return [this.info(sel)];
    return [h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, left ? `${plural(left, 'armée')} à placer` : 'Tout est placé'),
      h('p', {}, left ? touch ? 'Appui : +1. Long : choisir.' : 'Clic : +1. Clic droit : choisir.' : `${touch ? 'Appui long' : 'Clic droit'} pour corriger.`)))];
  }
  private orderDock(sel: number | null) {
    if (sel === null) { const n = this.todo().length; return [h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, n ? `${plural(n, 'unité')} sans ordre` : 'Toutes tes unités ont un ordre'), h('p', {}, n ? 'Touche une de tes unités.' : 'Tu peux valider le tour.')))]; }
    const chain = this.relay(sel);
    if (chain && chain.n > 0) {
      const a = this.avail(sel);
      return [h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, `Si tu prends ${this.tn(sel)}`), h('p', {}, a > 0 ? `${chain.sure ? '' : 'Jusqu’à '}${plural(a, 'armée')} à renvoyer. Touche une région voisine.` : 'Toutes ses armées ont un ordre.')))];
    }
    if (this.movable(sel) > 0) {
      const held = this.draft.hold.includes(sel), a = this.avail(sel);
      return [h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', {}, this.tn(sel)), h('p', {}, held ? 'Reste sur place. Touche une flèche pour changer.' : a > 0 ? `${plural(a, 'armée')} à envoyer` : 'Toutes ses armées ont un ordre.')), siteBtn(this.map, sel), !held && !this.draft.moves.some((m) => m.from === sel && m.n > 0) && h('button', { class: 'btn', title: 'Raccourci : R', onclick: this.holdHere }, 'Rester ici'))];
    }
    return [this.info(sel)];
  }
  private regionLine(r: number) {
    const R = this.map.regions[r], o = R.members.map((t) => this.v.owner[t]), mine = o.filter((x) => x === this.p.me).length;
    return h('div', { class: 'line' }, h('b', { class: 'zsq', style: { background: this.view.colorOf(r) } }, R.value), h('div', { class: 'grow' }, h('strong', {}, this.rn(r)), h('p', {}, mine === R.members.length ? this.v.broken?.includes(r) ? 'Zone complète, mais les Fangeux qui la bordent annulent son bonus.' : `Zone complète : +${R.value} armées par tour.` : `${mine} territoire${mine > 1 ? 's' : ''} sur ${R.members.length}. Il manque ${R.members.filter((t) => this.v.owner[t] !== this.p.me).map((t) => this.tn(t)).join(', ')}.`)), this.ib('close', 'Fermer', () => this.showRegion(null)));
  }
  private tabBtn(t: 'zones' | 'cartes' | 'journal', label: string, n = 0) { return h('button', { class: this.tab === t ? 'tab on' : 'tab', 'aria-pressed': String(this.tab === t), onclick: () => { this.tab = null; this.toggleTab(t); } }, glyph({ zones: 'drapeau', cartes: 'cartes', journal: 'rouleau' }[t], { zones: 'zones', cartes: 'cards', journal: 'log' }[t]), h('span', {}, label), n > 0 && h('em', {}, n)); }
  private drawSide() {
    if (!this.wide) return this.side.replaceChildren();
    const y = this.side.scrollTop;
    this.side.replaceChildren(h('h2', {}, 'Cartes'), this.panel('cartes'), h('h2', {}, 'Zones et bonus'), this.panel('zones'), h('h2', {}, 'Ordres'), this.panel('ordres'), h('h2', {}, 'Dernier tour'), this.panel('journal'));
    this.side.scrollTop = y;
  }
  private panel(t: Tab): HTMLElement {
    const v = this.v, me = this.p.me;
    if (t === 'zones') {
      const rows = this.map.regions.map((R, r) => { const o = R.members.map((m) => v.owner[m]), n = o.filter((x) => x === me).length, full = o[0] >= 0 && o.every((x) => x === o[0]) ? o[0] : -1; return { R, r, o, n, full }; }).sort((a, b) => b.n / b.R.members.length - a.n / a.R.members.length || b.R.value - a.R.value);
      return h('div', {}, h('p', { class: 'note' }, `Tenir tous les territoires d’une zone donne son bonus à chaque tour. Tu reçois ${plural(v.income, 'armée')} par tour${this.view.showHills ? `, chaque colline tenue comptant pour ${this.hillCost()}` : ''}${v.owed ? `. Ce tour-ci, un pouvoir adverse t’en a coûté ${v.owed}` : ''}.`), this.incomeNotes(), this.folkNow() && h('p', { class: 'note' }, h('b', {}, FACTIONS[v.players[me].faction].name + '. '), this.folkNow()),
        h('div', { class: 'zlist' }, rows.map((z) => h('button', { class: 'zrow' + (z.full === me ? (v.broken?.includes(z.r) ? ' spoiled' : ' full') : ''), onclick: () => this.showRegion(z.r) }, h('b', { style: { background: this.view.colorOf(z.r) } }, z.R.value), h('span', { class: 'grow' }, this.rn(z.r), v.broken?.includes(z.r) && h('small', {}, ' bonus cassé')), h('span', { class: 'pips' }, z.o.map((x) => h('i', { class: x === UNKNOWN ? 'fogged' : x < 0 ? 'neutral' : 'p' + x }))))),
        sitesOf(this.map).length > 0 && [h('p', { class: 'note site-head' }, h('b', {}, 'Monuments. '), 'Chacun donne son effet à qui tient sa région.'), siteList(this.map, (t) => { if (!this.wide) this.tab = null; this.draw(); this.view.center(t); openSite(this.map, t); }, (t) => h('span', { class: 'pips' }, h('i', { class: v.owner[t] === UNKNOWN ? 'fogged' : v.owner[t] < 0 ? 'neutral' : 'p' + v.owner[t] })))]));
    }
    if (t === 'cartes') {
      const need = shardsOf(this.p.settings, v.players[me].faction);
      return h('div', { class: 'cards' }, this.incomeNotes(), this.cardNotes(), v.cards.map((c) => {
        const used = this.draft.cards.find((x) => x.id === c.id);
        return h('div', { class: 'card' + (used ? ' used' : '') }, cardArt(c.type), h('div', { class: 'grow' }, h('strong', {}, CARDS[c.type].name), h('p', {}, used?.target !== undefined ? 'Cible : ' + [used.target, used.target2].filter((x) => x !== undefined).map((x) => this.tn(x!)).join(' et ') : CARDS[c.type].desc)),
          !this.locked && h('button', { class: 'btn small', onclick: () => (used ? this.cancelCard(c.id) : this.startCard(c)) }, used ? 'Annuler' : 'Jouer'));
      }), h('div', { class: 'pieces' }, h('span', { class: 'pips' }, Array.from({ length: need }, (_, i) => h('i', { class: i < v.pieces ? 'got' : 'neutral' }))), h('p', {}, `${v.pieces} fragment${v.pieces > 1 ? 's' : ''} sur ${need}. Prends au moins un territoire par tour pour en gagner un.`)));
    }
    if (t === 'ordres') {
      if (!this.draft.moves.length) return h('p', { class: 'note' }, 'Aucun déplacement pour l’instant.');
      const mv = (i: number, d: number) => { const a = this.draft.moves; [a[i], a[i + d]] = [a[i + d], a[i]]; this.changed(); };
      return h('ol', { class: 'olist' }, this.draft.moves.map((m, i) => h('li', { class: m === this.edit ? 'on' : '' }, h('button', { class: 'grow link', onclick: () => { this.phase = 'ordres'; this.region = null; this.sel = m.from; this.openOrder(m); this.tab = null; this.draw(); if (!this.view.inView(m.to)) this.view.center(m.to); } }, h('b', { class: this.v.owner[m.to] === this.p.me ? 'renf' : 'att' }, m.n), h('span', {}, `${this.tn(m.from)} vers ${this.tn(m.to)}`)),
        !this.locked && !this.wide && this.draft.moves.length > 1 && this.grip(m),
        !this.locked && this.wide && [h('button', { class: 'ib sm', 'aria-label': 'Exécuter plus tôt', disabled: i === 0, onclick: () => mv(i, -1) }, icon('up', 16)), h('button', { class: 'ib sm', 'aria-label': 'Exécuter plus tard', disabled: i === this.draft.moves.length - 1, onclick: () => mv(i, 1) }, icon('down', 16))])));
    }
    const ev = this.p.replay?.events.filter((e) => e.k !== 'vue' && e.k !== 'deploy') ?? [];
    return ev.length ? h('ol', { class: 'jlist' }, ev.map((e) => h('li', {}, h('i', { class: 'dot ' + ('p' in e && e.p >= 0 ? 'p' + e.p : 'neutral') }), this.say(e)))) : h('p', { class: 'note' }, 'Rien à raconter pour l’instant.');
  }

  // ---------- Résolution ----------
  private say(e: SeenEvent) { return tell(e, { me: this.p.me, who: (p) => this.who(p), tn: (t) => this.tn(t) }); }
  private renderReplay(owner: number[], armies: (number | null)[]) {
    const arrows = this.rp.all ? this.p.replay!.events.flatMap((e): Arrow[] => (e.k === 'move' && e.from !== null ? [{ from: e.from, to: e.to, n: e.n, kind: e.result === 'transfert' ? 'transfert' : 'attaque' }] : [])) : undefined;
    this.view.render({ owner, armies, me: this.p.me, arrows, creeps: this.replayChests, fuses: this.replayFuses, queens: this.replayQueens, goals: new Set(this.goals) }); this.hillOwners = null;
  }
  /** Pendant la résolution : les coffres pas encore ouverts à ce stade, et les bombes à retardement pas encore explosées. */
  private replayChests: Set<number> | undefined; private replayFuses: Map<number, number> | undefined; private replayQueens: Set<number> | undefined;
  private chestsAt(i: number) {
    const ev = this.p.replay!.events, now = this.v.creeps ?? [], opened = ev.flatMap((e) => (e.k === 'coffre' && !this.map.territories[e.hill].hill ? [e.hill] : []));
    // Un coffre disparaît quand on le voit s'ouvrir, sinon quand la région réapparaît sans lui.
    const gone = (t: number) => { const o = ev.findIndex((e) => e.k === 'coffre' && e.hill === t); return o >= 0 ? o : ev.findIndex((e) => e.patch.some(([x]) => x === t)); };
    // Un coffre de Chasse au trésor n'existe qu'à partir de son annonce.
    const had = this.p.replay!.creeps, turn = this.p.replay!.turn, born = new Map(ev.flatMap((e, k) => (e.k === 'tresor' ? e.ts.filter((t) => !had?.includes(t)).map((t): [number, number] => [t, k]) : [])));
    this.replayFuses = new Map([...(this.v.fuses ?? []).filter((f) => { const k = ev.findIndex((e) => e.k === 'card' && e.type === 'retard' && e.t === f.t); return f.until < turn + FUSE_TURNS || (k >= 0 && k < i); }).map((f): [number, number] => [f.t, f.until - turn + 1]), ...ev.flatMap((e, k): [number, number][] => (e.k === 'boum' && k >= i ? [[e.t, 1]] : []))]);
    // Une Reine choisie à la fin du premier tour n'y est pas encore ; une Reine tombée ce tour-ci siège jusqu'à sa chute.
    this.replayQueens = new Set([...(turn > 1 ? this.queens() : []), ...ev.flatMap((e, k) => (e.k === 'effet' && e.type === 'reine' && e.t !== undefined && k >= i ? [e.t] : []))]);
    this.replayChests = new Set([...new Set([...(had ?? [...now, ...opened]), ...born.keys()])].filter((t) => { if (born.has(t)) return born.get(t)! < i; if (now.includes(t)) return true; const at = gone(t); return at < 0 || at >= i; }));
  }
  private redrawReplay() { const s = this.view.scene; if (s) this.renderReplay(s.owner, s.armies); this.drawIlot(); }
  private toggle() { if (this.waiting) return void this.replay(); this.rp.playing = !this.rp.playing; this.rp.all = false; this.redrawReplay(); }
  /** Avance ou recule d'une action, puis reste en pause. */
  private jump(back: boolean) { if (this.waiting) return; this.rp.playing = this.rp.all = false; this.rp.step = !back; this.rp.back = back; this.redrawReplay(); }
  /** Tous les ordres visibles du tour d'un coup d'œil, en pause. */
  private showAll(on: boolean) { this.rp.all = on; if (on) { this.rp.playing = false; const ids = this.p.replay!.events.flatMap((e) => (e.k === 'move' && e.from !== null ? [e.from, e.to] : [])); this.view.fit(true, ids.length ? ids : undefined); } this.redrawReplay(); }
  private skip() { this.rp.skip = true; this.rp.playing = true; }
  private drawReplayDock() {
    this.dock.replaceChildren(...(this.waiting ? [h('div', { class: 'line' }, h('div', { class: 'grow' }, h('strong', { class: 'big' }, `Le tour ${this.p.replay!.turn} est joué`), h('p', {}, 'Tous les ordres sont connus.')), h('button', { class: 'btn primary', onclick: () => this.replay() }, icon('play', 18), 'Voir la résolution'))] : []));
  }
  private async replay() {
    const R = this.p.replay; if (!R) return;
    const id = ++this.rp.abort; this.mode = 'replay'; this.waiting = false; this.rp = { ...this.rp, playing: true, skip: false, step: false, back: false, all: false, abort: id };
    this.sel = this.edit = this.dep = this.region = null; this.tab = null;
    const owner = R.owner.slice(), armies = R.armies.slice();
    this.chestsAt(0);
    this.renderReplay(owner, armies); this.draw(); this.renderReplay(owner, armies);
    this.view.fit(true);
    const dead = () => this.rp.abort !== id, sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const cutShort = () => this.rp.skip || this.rp.step || this.rp.back || dead();
    const pause = async (ms: number) => { for (let t = ms / this.rp.speed; t > 0 && !cutShort(); t -= 40) await sleep(Math.min(40, t)); };
    const caption = (t: string, p: number) => { this.cap.className = 'caption on ' + (p >= 0 ? 'p' + p : 'neutral'); this.cap.textContent = t; };
    const patch = (e: SeenEvent) => { for (const [t, o, a] of e.patch) { owner[t] = o; armies[t] = a; } };
    await pause(700);
    const ev = R.events, silent = (e: SeenEvent) => e.k === 'vue' && !this.say(e);
    let last = '';
    /** Amène la caméra sur l'action et attend qu'elle soit posée. Sur un écran où toute la carte se lit, elle reste en vue globale. */
    const look = async (ids: number[]) => { if (this.view.readable) return; const key = ids.join(); if (key === last) return; last = key; const ms = 480 / this.rp.speed; this.view.frameOn(ids, ms); await pause(500); };
    const play = async (e: SeenEvent) => {
      const k = this.rp.speed, show = () => { patch(e); this.renderReplay(owner, armies); this.drawHud(); };
      if (e.k === 'vue') { const t = this.say(e); if (!t) return show(); const ids = e.patch.filter(([, o]) => o >= 0).map(([x]) => x); if (ids.length === 1) await look(ids); caption(t, -1); show(); ids.forEach((x) => this.view.pulse(x, e.patch.find((q) => q[0] === x)![1], 800 / k)); return pause(800); }
      const at = e.k === 'deploy' ? [e.t] : e.k === 'move' ? (e.from === null ? [e.to] : [e.from, e.to]) : e.k === 'card' ? [e.t, e.t2].filter((x): x is number => x !== undefined) : e.k === 'coffre' ? [e.hill] : e.k === 'tresor' ? e.ts : (e.k === 'renait' || e.k === 'effet' || e.k === 'leurre' || e.k === 'embuscade' || e.k === 'boum') && e.t !== undefined ? [e.t] : e.k === 'annule' ? [e.from, e.to] : [];
      if (e.k === 'victoire' || e.k === 'elimine' || e.k === 'abandon') { this.view.fit(true); last = ''; }
      if (at.length) await look(at);
      if (dead() || this.rp.skip) return;
      caption(this.say(e), 'p' in e ? e.p : -1);
      if (e.k === 'deploy') { show(); this.view.pulse(e.t, e.p, 650 / k); this.view.float(e.t, '+' + (e.n ?? '?'), e.p, 1100 / k); return pause(700); }
      if (e.k === 'move') {
        await this.view.shoot(e.from, e.to, e.p, e.n, 720 / k);
        if (dead()) return;
        if (e.result !== 'transfert') { if (e.lostA) this.view.float(e.to, '−' + e.lostA, e.p, 1100 / k, -20); if (e.lostD) this.view.float(e.to, '−' + e.lostD, e.def, 1100 / k, 20); }
        this.view.pulse(e.to, e.result === 'echec' ? 'echec' : e.p, 700 / k);
      } else if (e.k === 'renait' && e.t !== undefined) { this.view.pulse(e.t, e.p, 1000 / k); this.view.float(e.t, '+' + e.n, e.p, 1200 / k);
      } else if (e.k === 'effet') {
        const hit = e.type === 'explosion' || e.type === 'poignard' || e.type === 'peste'; if (e.type === 'reine' && e.t !== undefined) this.view.pulse(e.t, 'echec', 900 / k); if ((e.type === 'explosion' || e.type === 'poignard') && e.t !== undefined) this.view.pulse(e.t, 'echec', 700 / k);
        e.patch.forEach(([t, o, a]) => { if (o < 0) return; this.view.pulse(t, hit ? 'echec' : o, 900 / k); const d = a !== null && armies[t] !== null ? a - armies[t]! : 0; if (d) this.view.float(t, (d > 0 ? '+' : '−') + Math.abs(d), o, 1100 / k); });
      } else if (e.k === 'leurre' || e.k === 'embuscade' || e.k === 'boum') { this.view.pulse(e.t, 'echec', 900 / k); if (e.k === 'boum' && armies[e.t]) this.view.float(e.t, '−' + armies[e.t], -1, 1100 / k);
      } else if (e.k === 'tresor') { e.ts.forEach((t) => this.view.pulse(t, e.p, 1000 / k));
      } else if (e.k === 'card' && e.type === 'appel') { e.patch.forEach(([t, o]) => { this.view.pulse(t, o, 900 / k); this.view.float(t, '+1', o, 1100 / k); });
      } else if (e.k === 'demasque') { e.patch.forEach(([t, o]) => { if (o === e.p) this.view.pulse(t, o, 1000 / k); });
      } else if (e.k === 'card' && e.t !== undefined) { this.view.pulse(e.t, e.type === 'bombe' ? 'echec' : e.p, 900 / k); if (e.n) this.view.float(e.t, '−' + e.n, -1, 1100 / k); }
      show();
      await pause(e.k === 'move' ? (e.result === 'transfert' ? 350 : 750) : e.k === 'annule' || e.k === 'fragment' ? 600 : 1000);
    };
    for (let i = 0; i < ev.length && !this.rp.skip && !dead(); i++) {
      this.rp.step = false; this.chestsAt(['coffre', 'tresor', 'boum', 'card'].includes(ev[i].k) ? i + 1 : i); await play(ev[i]);
      if (!silent(ev[i])) while (!this.rp.playing && !cutShort()) await sleep(40);
      if (!this.rp.back || dead()) continue;
      // Reculer : on repart de l'état du début du tour et on rejoue sans image jusqu'à l'action d'avant.
      this.rp.back = false; let to = i - 1; while (to > 0 && silent(ev[to])) to--; to = Math.max(0, to);
      owner.splice(0, owner.length, ...R.owner); armies.splice(0, armies.length, ...R.armies); ev.slice(0, to).forEach(patch);
      this.renderReplay(owner, armies); this.drawHud(); last = ''; i = to - 1;
    }
    if (dead()) return;
    this.finish(ev.filter((e) => e.k === 'coffre' && e.p === this.p.me && e.type));
  }
  private finish(chests = this.p.replay!.events.filter((e) => e.k === 'coffre' && e.p === this.p.me && e.type)) {
    const again = store.get('seen:' + this.p.code, 0) >= this.p.replay!.turn;
    store.set('seen:' + this.p.code, this.p.replay!.turn); this.rp.abort++;
    this.cap.className = 'caption'; this.mode = 'plan'; this.draw();
    if (this.p.status === 'over') { this.view.fit(); this.openEnd(); return; }
    this.home(); if (!again) { this.openSites(); this.openChests(chests); }
  }
  /** Place gagnante, sauf si le joueur l'avait laissée à l'IA. */
  private verdict() { const w = this.v.winner!, s = this.p.seats[w]; return w === this.p.me && (this.ses.local || !s.bot) ? 'Victoire !' : `${w === this.p.me ? s.name : this.who(w)} l’emporte`; }
  /** Fenêtre de fin : le résultat, puis la revanche. Elle suit la partie en direct. */
  private end: { box: RematchBox; close: () => void } | null = null;
  private closeEnd() { this.end?.close(); this.end = null; }
  private openEnd = () => {
    this.closeEnd(); const box = new RematchBox(this.ses, this.follow);
    this.end = { box, close: modal(this.verdict(), h('div', { class: 'stack' }, h('p', {}, this.v.winBy === 'collines' ? 'Les trois collines étaient tenues à la fin du tour.' : this.v.winBy === 'mission' ? `Mission secrète remplie : ${this.v.winner === this.p.me ? 'tes' : 'ses'} quatre territoires sont marqués en or sur la carte.` : this.v.winBy === 'abandon' ? (this.v.winner === this.p.me ? 'Ton dernier adversaire a abandonné.' : this.quit && this.v.players[this.p.me].alive ? 'Tu as abandonné : la partie s’arrête.' : 'Son dernier adversaire a abandonné.') : 'Il ne reste plus personne en face.'), box.el), [...(this.p.film ? [{ label: 'Revoir la partie', run: this.watchFilm }] : []), { label: 'Regarder la carte' }]) };
  };
  /** Le replay complet se pose par-dessus la partie : la revanche continue de se suivre derrière. */
  private watchFilm = () => openFilm(() => this.ses.film());
  private rematchBtn(cls = '') {
    const r = this.p.rematch, { button } = rematchLine(this.p, this.ses.local); if (!button) return null;
    return h('button', { class: 'btn primary ' + cls, onclick: () => (r?.code ? this.follow(r.code) : this.openEnd()) }, button);
  }
  /** La fiche des monuments que je viens de prendre, une seule fois par monument et par appareil. */
  private openSites() {
    const key = 'monuments:' + this.map.id, known = store.get<string[]>(key, []), id = (t: number) => this.map.territories[t].id;
    const won = sitesOf(this.map).filter((t) => this.v.owner[t] === this.p.me && !known.includes(id(t))); if (!won.length) return;
    store.set(key, [...known, ...won.map(id)]); const T = won.map((t) => this.map.territories[t]);
    modal(T.length > 1 ? 'Monuments conquis' : T[0].site!.name, T.length > 1 ? h('div', { class: 'site-news' }, T.map((x) => h('section', {}, h('strong', {}, x.site!.name), siteCard(x.site!, x.name)))) : siteCard(T[0].site!, T[0].name), [{ label: 'Continuer', primary: true }]);
  }
  private openChests(list: SeenEvent[]) {
    const e = list[0]; if (!e || e.k !== 'coffre' || !e.type) return;
    const c = CARDS[e.type], loot = h('div', { class: 'loot', hidden: true }, cardArt(e.type, 88), h('strong', {}, c.name), h('p', {}, c.desc));
    const chest = h('button', { class: 'chest', 'aria-label': 'Ouvrir le coffre', onclick: () => { chest.classList.add('open'); chest.setAttribute('disabled', ''); setTimeout(() => { loot.hidden = false; chest.hidden = true; btn.hidden = false; btn.focus(); }, 420); } }, art('coffre', 'chest', 96), h('span', {}, 'Touche pour ouvrir'));
    const btn = h('button', { class: 'btn primary', hidden: true, onclick: () => { box.remove(); if (list.length > 1) this.openChests(list.slice(1)); } }, list.length > 1 ? 'Coffre suivant' : e.type === 'patate' ? 'Continuer' : 'Garder la carte');
    const box = h('div', { class: 'veil' }, h('div', { class: 'modal center', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Coffre' }, h('h2', {}, `Coffre : ${this.tn(e.hill)}`), chest, loot, btn));
    document.body.append(box); chest.focus();
  }
}

/** Raconte un événement en une ligne. `at` : qui lit, et comment nommer joueurs et territoires. */
export function tell(e: SeenEvent, at: { me: number; who: (p: number) => string; tn: (t: number) => string }): string {
  const { who, tn } = at;
  const me = 'p' in e && e.p === at.me, W = me && ['move', 'coffre'].includes(e.k) && !(e.k === 'move' && e.result === 'transfert') ? 'Tu' : 'p' in e ? who(e.p) : '', q = (n: number | null) => (n === null ? '?' : n);
  switch (e.k) {
    case 'deploy': return `${W} : +${q(e.n)} à ${tn(e.t)}`;
    case 'card': if (e.won !== undefined) return e.type === 'quitte' ? `${W} : Quitte ou double, renforts ${e.won ? 'doublés' : 'perdus'}` : e.won ? `${W} : Colons à ${tn(e.t!)}, le territoire était neutre` : `${W} : Colons à ${tn(e.t!)}, pari perdu, aucun renfort ce tour-ci`;
      return `${W} : ${CARDS[e.type].name}${e.t !== undefined ? ' sur ' + tn(e.t) : ''}${e.t2 !== undefined ? (e.t !== undefined ? ' et ' : ' sur ') + tn(e.t2) : ''}${e.n ? ` (${plural(e.n, 'armée détruite', 'armées détruites')})` : ''}`;
    case 'move': return e.result === 'transfert' ? `${W} : ${q(e.n)} vers ${tn(e.to)}` : e.result === 'conquete' ? `${W} ${me ? 'prends' : 'prend'} ${tn(e.to)} avec ${q(e.n)} (pertes : ${q(e.lostA)})` : `${W} ${me ? 'échoues' : 'échoue'} devant ${tn(e.to)} (pertes : ${q(e.lostA)}, en face : ${q(e.lostD)})`;
    case 'annule': return `Ordre annulé, ${tn(e.from)} vers ${tn(e.to)} : ${e.why === 'perdu' ? 'territoire perdu' : 'plus d’armée disponible'}`;
    case 'effet': {
      const at = e.t !== undefined ? tn(e.t) : 'Un territoire';
      if (e.type === 'reine') return me ? `Ta Reine tombe à ${at}` : `La Reine de ${W} tombe à ${at}`;
      if (e.type === 'vautour') return `${at}, laissé vide, rejoint ${me ? 'tes Vautours' : W}`;
      if (e.type === 'conversion') return `${at} se convertit et rejoint ${me ? 'tes Prêcheurs' : W}`;
      if (e.type === 'squelette') return `Les morts ${me ? 'de tes territoires' : `de ${W}`} se relèvent ou se recouchent`;
      return e.type === 'explosion' ? `${at} explose à la figure des voisins` : e.type === 'repousse' ? `${at} tombe, un voisin repousse` : e.type === 'poignard' ? `${me ? 'Tes Assassins frappent' : 'Un assassin frappe'}${e.t !== undefined ? ' à ' + at : ''}` : e.type === 'peste' ? `La peste frappe ${e.t !== undefined ? at : 'les grandes armées'}` : 'Une malédiction ronge les terres prises'; // journaux d’avant le changement des Maudits
    }
    case 'maudit': return `${me ? 'Pouvoir adverse' : W} : ${plural(e.n, 'renfort')} en moins au prochain tour`;
    case 'demasque': return me ? 'Ton déguisement tombe' : `${W} se démasque : c’étaient ${FACTIONS.changelins.name}`;
    case 'leurre': return e.why === 'pris' ? me ? `Ton leurre à ${tn(e.t)} tombe avec le territoire` : `C’était un leurre : ${tn(e.t)} avait bien moins d’armées` : `${me ? 'Ton leurre se dissipe' : 'C’était un leurre, il se dissipe'} à ${tn(e.t)}`;
    case 'embuscade': return `${me ? 'Ton embuscade se découvre' : 'Embuscade !'} ${me ? 'à ' : ''}${tn(e.t)}${me ? '' : ' n’était pas vide'}`;
    case 'patate': return e.from !== undefined ? me ? `${who(e.from)} te refile la Patate chaude` : `${e.from === at.me ? 'Tu refiles' : `${who(e.from)} refile`} la Patate chaude à ${who(e.p)}` : `${me ? 'Tu tires' : `${who(e.p)} tire`} la Patate chaude d’un coffre`;
    case 'boum': return `La bombe à retardement rase ${tn(e.t)}`;
    case 'tresor': return `Chasse au trésor : ${plural(e.ts.length, 'coffre')} ${e.ts.length > 1 ? 'apparaissent' : 'apparaît'}`;
    case 'renait': return `${me ? 'Tu renais' : `${W} renaît`} de ses cendres${e.t !== undefined ? ` à ${tn(e.t)}` : ''} avec ${plural(e.n, 'armée')}`.replace('Tu renais de ses', 'Tu renais de tes');
    case 'abandon': return me ? 'Tu as abandonné' : `${W} a abandonné`;
    case 'elimine': return me ? 'Tu es éliminé' : `${W} est éliminé`;
    case 'coffre': return `${W} ${me ? 'ouvres' : 'ouvre'} le coffre de ${tn(e.hill)}${e.type ? ' : ' + CARDS[e.type].name : ''}`;
    case 'fragment': return e.complete ? 'Carte Renfort complétée' : 'Fragment de carte gagné';
    case 'victoire': return me ? 'Tu gagnes la partie' : `${W} gagne la partie`;
    case 'vue': return e.patch.map(([t, o]) => (o >= 0 ? `${tn(t)} passe à ${who(o)}` : '')).filter(Boolean).join(', ');
  }
}

/** Ouvre le replay d'une partie finie, au début du tour `turn` s'il est donné. Son code n'est chargé qu'à ce moment. */
export async function openFilm(load: () => Promise<Film>, turn?: number) {
  if (document.querySelector('.cine')) return; toast('Chargement du replay…');
  try { const [film, { ReplayScreen }] = await Promise.all([load().then(async (f) => { await needMap(f.settings.mapId); return f; }), import('./replay')]); document.querySelector('.toast')?.classList.remove('on'); if (!document.querySelector('.cine')) new ReplayScreen(film, turn); }
  catch (e) { toast(e instanceof TypeError ? 'Le replay ne s’est pas chargé. Recharge la page et réessaie.' : (e as Error).message); }
}

export async function shareGame(code: string) {
  const url = `${location.origin}/g/${code}`;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'LASTOMBÉ', text: 'Rejoins ma partie LASTOMBÉ', url }); else { await navigator.clipboard.writeText(url); toast('Lien copié'); } }
  catch (e) { if ((e as Error).name !== 'AbortError') modal('Lien de la partie', h('p', { class: 'selectable' }, url)); }
}
export function rules(p?: Packet) {
  const s = p?.settings, a = String(s?.attack ?? 0.6).replace('.', ','), d = String(s?.defense ?? 0.7).replace('.', ',');
  modal('Règles', h('div', { class: 'rules' },
    h('p', {}, h('b', {}, 'Le tour. '), 'Tout le monde planifie en secret, puis tous les ordres se jouent ensemble : renforts, cartes, puis déplacements, un ordre par joueur à tour de rôle. L’ordre de ta liste compte.'),
    h('p', {}, h('b', {}, 'Le combat. '), `Sans hasard : chaque attaquant tue ${a} défenseur, chaque défenseur tue ${d} attaquant, arrondi au plus proche. Une armée ne se déplace qu’une fois par tour. ${s?.guard ? 'Une armée reste toujours en garde.' : 'Tu peux tout envoyer : la région vide reste à toi, mais n’importe qui peut la prendre sans perte.'}`),
    h('p', {}, h('b', {}, 'L’abandon. '), 'À deux joueurs, l’autre gagne aussitôt. À plus, les territoires de celui qui part redeviennent neutres avec leurs armées (2 dans un territoire vide), et il regarde la suite sans brouillard.'),
    s?.fog !== 'aucun' && h('p', {}, h('b', {}, 'Le brouillard. '), 'Tu vois tes territoires et leurs voisins. Toute action qui touche un territoire que tu vois se montre en entier, même si elle part du brouillard ou s’y perd.'),
    h('p', {}, h('b', {}, 'Les zones. '), `Tu reçois ${s?.baseIncome ?? 5} armées par tour, plus le bonus de chaque zone que tu tiens en entier. C’est la clé de la partie.`),
    !!p && sitesOf(MAPS[p.settings.mapId]).length > 0 && h('p', {}, h('b', {}, 'Les monuments. '), 'Chaque monument donne un effet à qui tient sa région : une merveille rapporte 1 ou 2 renforts par tour, une forteresse se défend mieux, un point de vue voit loin. Leur place est connue de tous, et personne ne commence dessus. Touche un monument pour lire son histoire.'),
    h('p', {}, h('b', {}, 'Les cartes. '), `Un tour avec au moins une conquête donne un fragment. ${s?.piecesPerCard ?? 4} fragments font une carte Renfort de ${s?.reinforceValue ?? 5} armées.`),
    (!s || s.mode === 'mission') && h('p', {}, h('b', {}, 'La mission secrète. '), `Chaque joueur reçoit ${MISSION_SIZE} territoires éparpillés, différents de ceux des autres et connus de lui seul. Tenir les siens à la fin d’un tour donne la victoire, comme éliminer tout le monde. Si deux joueurs réussissent au même tour, celui qui a le plus de territoires gagne, puis le plus d’armées.`),
    (!s || s.mode === 'collines') && h('p', {}, h('b', {}, 'Les trois collines. '), `Tout le monde voit toujours qui les possède. En tenir une coûte ${plural(Math.abs(s?.hillIncome ?? DEFAULTS.hillIncome), 'renfort')} par tour. Tenir les trois à la fin d’un tour donne la victoire.`),
    s?.creep && h('p', {}, h('b', {}, 'Les creeps. '), `Certains neutres ont ${CREEP_ARMIES} défenseurs et gardent un coffre. Tout le monde connaît leur place dès le départ, même dans le brouillard. Si un coffre est pris hors de ta vue, il reste affiché jusqu’à ce que tu revoies la région. Celui qui prend la région gagne une carte au hasard, une seule fois : ${CARD_TYPES.filter((c) => s.chest[c] ?? DEFAULTS.chest[c]).map((c) => CARDS[c].name).join(', ')}.`),
    s?.factions && h('p', {}, h('b', {}, 'Les peuples (à l’essai). '), 'Au premier tour, chacun choisit entre trois peuples tirés au hasard. Ils restent secrets jusqu’à la fin de ce tour.'),
    s?.factions && PLAYABLE.map((f) => h('p', { class: 'folk-rule' }, folkArt(f, 40), h('span', {}, h('b', {}, FACTIONS[f].name + '. '), FACTIONS[f].desc, FACTIONS[f].lore && h('em', {}, ' ' + FACTIONS[f].lore))))));
}
