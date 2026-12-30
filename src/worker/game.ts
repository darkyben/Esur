import { DurableObject } from 'cloudflare:workers';
import { DEFAULTS, MAPS, chooseFaction, createGame, isMap, isMode, mustChoose, nextRandom, resolveTurn, sanitize, viewFor, type GameState, type Orders, type SeenEvent, type Settings } from '../engine/engine';
import { addTally, frameOf, newTally, losersFirst, countIn, ranks, type Tally } from '../engine/results';
import { surrender } from '../engine/abandon';
import { filmOf, packTurn, startOf, type Film as FullFilm, type Packed, type Start } from '../engine/film';
import { duelsOf, type GameDuels } from '../engine/duels';
import { assignColors, recolor, type ColorId, type Look } from '../engine/look';
import { type Archive, BOT_NAMES, MAX_SEATS, MODE_NAMES, REMATCH_HOURS, TURN_HOURS, type NewGame, type Packet, type Rematch, type Replay, type Theme } from '../engine/protocol';
import { chooseMissing } from '../ai/bot';
import { Minds } from '../ai/minds';
import { newCode, type Env, type Res } from './index';
import type { User } from './hub';

interface SeatRow { uid: string | null; name: string; bot: boolean; /** blason et couleur préférés */ look?: Look; /** couleur donnée pour la partie, fixée au départ */ color?: ColorId; /** celui qui a abandonné cette place */ quit?: { uid: string; name: string; /** tour du départ ; la décimale garde l'ordre des départs d'un même tour */ turn?: number; /** spectateur : ses régions sont neutres. Absent des abandons d'avant le 30 décembre 2026, où une IA reprenait la place. */ watch?: true } }
/** La revanche : places qui ne rejouent pas, fin du choix réservé au perdant, puis la partie lancée. */
interface Next { out: number[]; until: number | null; code?: string; map?: string }
interface Film { from: number; frames: string[]; tally: Tally[] | null }
interface Meta { code: string; site: string; host: string; theme: Theme; settings: Pick<Settings, 'mode' | 'fog' | 'factions'> & Partial<Pick<Settings, 'mapId'>>; turnHours: number | null; status: Packet['status']; seats: SeatRow[]; deadline: number | null; nudged: number; ended?: number; /** le résultat est dans l'annuaire */ recorded?: boolean; /** invités qui n'ont pas encore répondu */ invited?: { uid: string; name: string; by: string }[]; rematch?: Next }
const err = (error: string, status = 400) => ({ error, status });
const rand32 = () => crypto.getRandomValues(new Int32Array(1))[0];

/** Une partie = un objet durable. Lui seul connaît l'état complet ; les clients ne reçoivent que leur vue. */
export class Game extends DurableObject<Env> {
  private meta: Meta | null; private state: GameState | null; private orders: Record<number, Orders>; private replays: Replay[] | null; private film: Film | null; private minds = new Minds();
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    this.meta = this.read('meta'); this.state = this.read('state'); this.orders = this.read('orders') ?? {}; this.replays = this.read('replays'); this.film = this.read('film'); this.auto = this.read('auto') ?? []; this.gone = this.read('gone') ?? [];
    // Salons d'avant l'adaptation aux présents : les places vides n'existent plus.
    if (this.meta?.status === 'lobby') this.meta.seats = this.meta.seats.filter((s) => s.uid || s.bot);
  }
  private read<T>(k: string): T | null { const r = this.ctx.storage.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; }
  /** Tours résolus, pas encore écrits. */
  private fresh: [number, Packed[]][] = [];
  /** Les [tour, place] joués par l'IA à la place d'un absent, pour ne pas prêter ses choix au joueur dans les statistiques. */
  private auto: [number, number][] = [];
  private put(k: string, v: unknown) { this.ctx.storage.sql.exec('INSERT OR REPLACE INTO kv VALUES (?, ?)', k, JSON.stringify(v)); }
  /** Abandons depuis la dernière résolution : racontés au début de la prochaine. */
  private gone: SeenEvent[] = [];
  /** La place d'un joueur. Celui qui a abandonné la garde comme spectateur, et la retrouve dans tous les cas une fois la partie finie, pour la revanche. */
  private seatOf(uid: string) {
    const m = this.meta; if (!m) return -1;
    const i = m.seats.findIndex((s) => s.uid === uid && !s.bot); return i < 0 ? m.seats.findIndex((s) => s.quit?.uid === uid && (m.status === 'over' || s.quit.watch)) : i;
  }
  /** Humains encore en jeu qui n'ont pas validé. */
  private waiting() { return this.meta!.seats.flatMap((s, i) => (!s.bot && this.state?.players[i].alive && !this.orders[i] ? [i] : [])); }

  /** La couleur de chaque place : fixée au départ, provisoire dans le salon. */
  private colors(): ColorId[] { const s = this.meta!.seats; return s.every((x) => x.color) ? s.map((x) => x.color!) : assignColors(s.map((x) => x.look?.color)); }

  // ---------- Avant la partie ----------
  async create(code: string, user: User, n: NewGame, site: string, friends: { uid: string; name: string }[] = []): Promise<Res<Packet>> {
    if (this.meta) return err('Réessaie.', 409);
    const settings = { mapId: isMap(n.mapId) ? n.mapId : DEFAULTS.mapId, mode: isMode(n.mode) ? n.mode : 'conquete', fog: n.fog === 'leger' || n.fog === 'aucun' ? n.fog : 'normal', factions: !!n.factions, creep: n.creep !== false } as const;
    this.meta = { code, site, host: user.id, theme: n.theme === 'spatial' ? 'spatial' : 'fantastique', settings, turnHours: TURN_HOURS.includes(Number(n.turnHours)) ? Number(n.turnHours) : null, status: 'lobby', seats: [{ uid: user.id, name: user.name, bot: false, look: user.look }], deadline: null, nudged: 0 };
    for (let k = Math.min(MAX_SEATS - 1, Number(n.bots) || 0); k > 0; k--) this.pushBot();
    this.ask(user, friends);
    this.put('meta', this.meta); await this.publish(); return this.packet(user.id);
  }
  private pushBot() { const s = this.meta!.seats; s.push({ uid: null, name: BOT_NAMES.find((b) => !s.some((x) => x.name === b)) ?? 'IA', bot: true }); }
  /** Ajoute des invités et les prévient. Une invitation ne réserve pas de place : les premiers arrivés jouent. */
  private ask(by: User, list: { uid: string; name: string }[]) {
    const m = this.meta!, inv = (m.invited ??= []), fresh = list.filter((x) => !inv.some((i) => i.uid === x.uid) && !m.seats.some((s) => s.uid === x.uid));
    inv.push(...fresh.map((x) => ({ ...x, by: by.name })));
    this.tell(fresh.map((x) => x.uid), `${by.name} t’invite à jouer`, `${MAPS[m.settings.mapId ?? DEFAULTS.mapId].name}, ${MODE_NAMES[m.settings.mode]}. Touche pour rejoindre.`);
  }
  /** Le salon, si ce joueur y est (et s'il en est l'hôte, quand il le faut). */
  private lobby(uid: string, host = false): Res<Meta> {
    const m = this.meta; if (!m || this.seatOf(uid) < 0) return err('Tu n’es pas dans cette partie.', 403);
    if (m.status !== 'lobby') return err('La partie a déjà commencé.', 409);
    return host && m.host !== uid ? err('Seul le créateur peut faire ça.', 403) : { ok: m };
  }
  async invite(user: User, friends: { uid: string; name: string }[]): Promise<Res<Packet>> {
    const l = this.lobby(user.id); if ('error' in l) return l;
    this.ask(user, friends); this.put('meta', l.ok); await this.publish(); return this.packet(user.id);
  }
  async decline(user: User): Promise<Res<true>> {
    const m = this.meta, i = m?.invited?.findIndex((x) => x.uid === user.id) ?? -1; if (i < 0) return { ok: true };
    m!.invited!.splice(i, 1); this.put('meta', m); await this.publish(); this.tell([m!.host], `${user.name} ne vient pas`, 'Lance la partie sans attendre, ou invite quelqu’un d’autre.');
    return { ok: true };
  }
  async addBot(uid: string): Promise<Res<Packet>> {
    const l = this.lobby(uid, true); if ('error' in l) return l;
    if (l.ok.seats.length >= MAX_SEATS) return err('La partie est complète.', 409);
    this.pushBot(); this.put('meta', l.ok); await this.publish(); return this.packet(uid);
  }
  /** Retire une IA ou un joueur du salon. Le nom confirme la place, qui a pu changer entre-temps. */
  async remove(uid: string, seat: number, name: string): Promise<Res<Packet>> {
    const l = this.lobby(uid, true); if ('error' in l) return l;
    const s = l.ok.seats[seat]; if (s && s.name === name && s.uid !== uid) { l.ok.seats.splice(seat, 1); this.put('meta', l.ok); await this.publish(); }
    return this.packet(uid);
  }
  /** Quitte le salon. Si l'hôte part, un autre joueur prend sa place ; sans personne, la partie est annulée. */
  async leave(uid: string): Promise<Res<true>> {
    const l = this.lobby(uid); if ('error' in l) return l;
    const m = l.ok; m.seats.splice(this.seatOf(uid), 1); const next = m.seats.find((s) => s.uid);
    if (!next) { this.ctx.storage.sql.exec('DELETE FROM kv'); this.meta = null; this.broadcast(); await this.env.HUB.getByName('hub').drop(m.code); return { ok: true }; }
    if (m.host === uid) { m.host = next.uid!; this.tell([m.host], 'La partie est à toi', 'Son créateur est parti : c’est à toi de la lancer.'); }
    this.put('meta', m); await this.publish(); return { ok: true };
  }
  async join(user: User): Promise<Res<true>> {
    const m = this.meta; if (!m) return err('Aucune partie avec ce code.', 404);
    if (this.seatOf(user.id) >= 0) return { ok: true };
    if (m.status !== 'lobby') return err('Cette partie a déjà commencé.', 409);
    // Un joueur passe avant une IA quand la partie est pleine.
    if (m.seats.length >= MAX_SEATS) { const b = m.seats.map((s) => s.bot).lastIndexOf(true); if (b < 0) return err('Cette partie est complète.', 409); m.seats.splice(b, 1); }
    const at = m.seats.findIndex((s) => s.bot); m.seats.splice(at < 0 ? m.seats.length : at, 0, { uid: user.id, name: user.name, bot: false, look: user.look });
    m.invited = m.invited?.filter((x) => x.uid !== user.id);
    this.put('meta', m); await this.publish();
    if (m.host !== user.id) this.tell([m.host], `${user.name} a rejoint ta partie`, m.invited?.length ? `En attente : ${m.invited.map((x) => x.name).join(', ')}.` : 'Tout le monde est là, tu peux la lancer.');
    return { ok: true };
  }
  async start(uid: string): Promise<Res<Packet>> {
    const m = this.meta; if (!m || m.host !== uid) return err('Seul le créateur peut lancer la partie.', 403);
    if (m.status !== 'lobby') return this.packet(uid);
    if (m.seats.length < 2) return err('Invite un ami ou ajoute une IA pour commencer.');
    await this.begin();
    this.tell(m.seats.flatMap((s) => (s.uid && s.uid !== uid ? [s.uid] : [])), 'La partie commence', 'Donne tes premiers ordres.');
    return this.packet(uid);
  }
  /** Distribue la carte et ouvre le premier tour. */
  private async begin() {
    const m = this.meta!; m.invited = []; this.colors().forEach((c, i) => { m.seats[i].color = c; });
    this.state = createGame(m.seats.length, rand32(), m.settings);
    this.film = { from: 1, frames: [frameOf(this.state)], tally: newTally(m.seats.length) }; this.put('film', this.film);
    m.status = 'playing'; await this.arm();
    this.put('state', this.state); this.put('meta', m); await this.publish();
  }

  // ---------- Tours ----------
  /** Choix du peuple au premier tour. Personne n'est prévenu : le peuple reste secret jusqu'à la résolution. */
  async faction(uid: string, f: unknown): Promise<Res<Packet>> {
    const i = this.seatOf(uid), s = this.state; if (i < 0 || !s || this.meta!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    if (chooseFaction(s, i, f)) this.put('state', s);
    else if (mustChoose(s, i)) return err('Ce peuple ne t’est pas proposé.');
    return this.packet(uid); // déjà choisi, sur un autre appareil par exemple : on renvoie simplement la partie
  }
  async commit(uid: string, turn: number, raw: unknown): Promise<Res<Packet>> {
    const i = this.seatOf(uid), s = this.state; if (i < 0 || !s || this.meta!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    if (turn !== s.turn) return err('Ce tour est déjà résolu.', 409);
    if (!s.players[i].alive) return err('Tu es éliminé.', 403);
    if (mustChoose(s, i)) return err('Choisis d’abord ton peuple.', 409);
    this.orders[i] = sanitize(s, i, raw); this.put('orders', this.orders);
    const w = this.waiting();
    if (!w.length) await this.resolve();
    else {
      if (w.length === 1 && this.meta!.nudged !== s.turn && this.meta!.seats.filter((x) => !x.bot).length > 1) { this.meta!.nudged = s.turn; this.put('meta', this.meta); this.tell([this.meta!.seats[w[0]].uid!], 'On n’attend plus que toi', `Tour ${s.turn} : donne tes ordres pour lancer la résolution.`); }
      await this.publish();
    }
    return this.packet(uid);
  }
  async uncommit(uid: string): Promise<Res<Packet>> {
    const i = this.seatOf(uid); if (i < 0 || this.meta!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    const mine = this.orders[i]; delete this.orders[i]; this.put('orders', this.orders); await this.publish();
    const p = await this.packet(uid); if ('ok' in p && mine) p.ok.orders = mine; return p;
  }
  /** Abandon : à deux, la partie s'arrête ; à plus, ses régions redeviennent neutres et il reste spectateur (voir `surrender`). */
  async resign(uid: string): Promise<Res<Packet>> {
    const i = this.seatOf(uid), m = this.meta, s = this.state; if (i < 0 || !s || m!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    const seat = m!.seats[i], { name } = seat; if (seat.quit || !s.players[i].alive) return err('Tu ne joues plus dans cette partie.', 409);
    if (!this.read<Start>('rec')) this.put('rec', startOf(s)); // le replay part de la carte d'avant l'abandon
    this.film ??= { from: s.turn, frames: [frameOf(s)], tally: null };
    const { state, patch } = surrender(s, i), turn = s.turn;
    m!.seats[i] = { ...seat, bot: true, uid: null, quit: { uid, name, watch: true, turn: turn + (1 + m!.seats.filter((x) => x.quit).length) / 10 } };
    this.state = state; delete this.orders[i]; this.gone.push({ k: 'abandon', p: i, patch });
    if (state.winner !== null) {
      this.fresh.push([turn, [...this.gone, { k: 'victoire', p: state.winner, by: 'abandon', patch: [] }]]); this.gone = []; this.orders = {}; this.film.frames.push(frameOf(state));
      await this.settle('');
    } else {
      this.ctx.storage.transactionSync(() => { this.put('state', state); this.put('orders', this.orders); this.put('film', this.film); this.put('gone', this.gone); this.put('meta', m); });
      if (!this.waiting().length) await this.resolve();
      else { await this.publish(); this.tell(m!.seats.flatMap((x, k) => (x.uid && !x.bot && state.players[k].alive ? [x.uid] : [])), `${name} a abandonné`, 'Ses territoires redeviennent neutres, avec leurs armées.'); }
    }
    return this.packet(uid);
  }
  private async arm() {
    const m = this.meta!; m.deadline = m.turnHours && m.status === 'playing' ? Date.now() + m.turnHours * 3600e3 : null;
    const at = m.deadline ?? (m.rematch && !m.rematch.code ? m.rematch.until : null);
    if (at) await this.ctx.storage.setAlarm(at); else await this.ctx.storage.deleteAlarm();
  }
  /** Échéance : l'IA joue le tour des absents, qui gardent leur place. */
  async alarm() { const m = this.meta; if (m?.status === 'over') return this.openRematch(); if (m?.status !== 'playing' || !m.deadline) return; if (Date.now() < m.deadline - 1000) return void (await this.ctx.storage.setAlarm(m.deadline)); await this.resolve(); }

  private step(watch: boolean) {
    const m = this.meta!, s = this.state!, r = { rng: rand32() }, rand = () => nextRandom(r); chooseMissing(s, rand);
    s.players.forEach((p, i) => { if (p.alive && !m.seats[i].bot && !this.orders[i]) this.auto.push([s.turn, i]); });
    const before = s.players.map((_, p) => viewFor(s, p));
    const all = s.players.map((p, i) => (!p.alive ? null : this.orders[i] ?? sanitize(s, i, this.minds.orders(before[i], rand, m.seats.some((x, k) => !x.bot && s.players[k].alive)))));
    // Le replay complet : un départ, puis un enregistrement par tour. Il reste ici jusqu'à la fin de la partie.
    if (!this.fresh.length && !this.read<Start>('rec')) this.put('rec', startOf(s));
    const res = resolveTurn(s, all, watch); if (watch) this.fresh.push([s.turn, [...this.gone, ...packTurn(s, res)]]);
    if (watch) this.replays = res.seen.map((events, p) => ({ turn: s.turn, owner: before[p].owner, armies: before[p].armies, creeps: before[p].creeps, events: [...this.gone.map((e): SeenEvent => ({ ...e, patch: [] })), ...events] })); // la carte de départ les montre déjà
    this.gone = [];
    // Partie commencée avant l'historique : on garde ce qui reste à jouer, sans compteurs.
    this.film ??= { from: s.turn, frames: [frameOf(s)], tally: null };
    this.film.frames.push(frameOf(res.state)); if (this.film.tally) addTally(this.film.tally, res.all);
    this.state = res.state; this.orders = {};
  }
  private async resolve() {
    const m = this.meta!, turn = this.state!.turn; this.step(true);
    const humans = () => m.seats.some((s, i) => !s.bot && this.state!.players[i].alive);
    // Plus aucun humain en jeu : les IA terminent la partie d'une traite.
    for (let k = 0; k < 60 && this.state!.winner === null && !humans(); k++) this.step(true);
    if (this.state!.winner === null && !humans()) { const n = this.state!.players.map((_, p) => this.state!.owner.filter((o) => o === p).length); this.state!.winner = n.indexOf(Math.max(...n)); this.state!.winBy = 'elimination'; }
    await this.settle(`Tour ${turn} résolu`);
  }
  /** Écrit ce qui vient de se jouer, clôt la partie s'il y a un vainqueur, et prévient les joueurs. */
  private async settle(title: string) {
    const m = this.meta!;
    if (this.state!.winner !== null) { m.status = 'over'; m.ended = Date.now(); m.rematch = { out: [], until: null }; this.reserveChoice(); }
    await this.arm();
    this.ctx.storage.transactionSync(() => { this.put('state', this.state); this.put('orders', this.orders); this.put('replays', this.replays); this.put('film', this.film); this.put('auto', this.auto); this.put('gone', this.gone); this.put('meta', m); for (const [t, x] of this.fresh.splice(0)) this.put('rec:' + t, x); });
    await this.record();
    await this.publish();
    const uids = m.seats.flatMap((s) => (s.uid && !s.bot ? [s.uid] : []));
    if (m.status === 'over') {
      const won = `${m.seats[this.state!.winner!].name} l’emporte${this.state!.winBy === 'abandon' ? ' par abandon' : ''}.`, pick = this.picker(), who = this.humans().map((i) => this.uidOf(i)!);
      this.tell(who.filter((u) => u !== this.uidOf(pick)), 'La partie est terminée', `${won} ${this.nameOf(pick)} choisit la carte de la revanche.`);
      this.tell([this.uidOf(pick)!], 'À toi de choisir la carte', `${won} Choisis la carte de la revanche.`);
    }
    else this.tell(uids, title, 'Viens voir la résolution et donner tes ordres.');
  }

  // ---------- Revanche ----------
  private over() { return this.meta?.status === 'over'; }
  private uidOf(i: number) { const x = this.meta!.seats[i]; return x ? x.quit?.uid ?? (x.bot ? null : x.uid) : null; }
  private nameOf(i: number) { const x = this.meta!.seats[i]; return x?.quit?.name ?? x?.name ?? ''; }
  /** Places tenues par un humain au départ, même s'il est parti en cours de route. */
  private humans() { return this.meta!.seats.flatMap((_, i) => (this.uidOf(i) ? [i] : [])); }
  /** Les parties finies avant la revanche y ont droit aussi : tout le monde peut y choisir la carte. */
  private get next(): Next { return (this.meta!.rematch ??= { out: [], until: this.humans().length > 1 ? this.meta!.ended ?? 1 : null }); }
  /** Le perdant parmi ceux qui rejouent, ou -1. */
  private picker() {
    const m = this.meta!, f = this.film, out = this.next.out, land = (p: number, turn: number) => countIn(f?.frames[turn - f.from] ?? '', p);
    return losersFirst(this.state!, this.humans().filter((i) => !out.includes(i)), m.seats.map((x) => (x.quit ? x.quit.turn ?? 0 : null)), land)[0] ?? -1;
  }
  /** Ouvre le délai pendant lequel le perdant est seul à pouvoir choisir. Inutile s'il est seul à rejouer. */
  private reserveChoice() { const r = this.next; r.until = this.humans().length - r.out.length > 1 ? Date.now() + REMATCH_HOURS * 3600e3 : null; }
  private rematchInfo(me: number): Rematch {
    const r = this.next, picker = this.picker(), mine = !r.out.includes(me) && !r.code;
    return { picker, name: this.nameOf(picker), can: mine && (me === picker || (r.until !== null && Date.now() >= r.until)), until: r.until, out: r.out, code: r.code ?? null, map: r.map ?? null };
  }
  /** Le perdant n'a pas choisi à temps : la main passe à tous. Rien ne démarre sans quelqu'un pour jouer. */
  private async openRematch() {
    const r = this.next; if (r.code || !r.until) return;
    if (Date.now() < r.until - 1000) return void (await this.ctx.storage.setAlarm(r.until));
    r.until = Math.min(r.until, Date.now()); this.put('meta', this.meta); await this.publish();
    const pick = this.picker(); this.tell(this.humans().filter((i) => i !== pick && !r.out.includes(i)).map((i) => this.uidOf(i)!), 'La revanche attend une carte', `${this.nameOf(pick)} n’a pas choisi. Le premier qui choisit lance la partie.`);
  }
  /** Ne pas rejouer, ou changer d'avis. Si c'était au tour de ce joueur de choisir, la main passe au perdant suivant. */
  async sitOut(uid: string, out: boolean): Promise<Res<Packet>> {
    const i = this.seatOf(uid), m = this.meta; if (i < 0 || m!.status !== 'over') return err('Cette partie n’est pas finie.', 409);
    const r = this.next; if (r.code || this.launching) return err('La revanche est déjà lancée.', 409);
    const before = this.picker(); r.out = r.out.filter((x) => x !== i); if (out) r.out.push(i);
    const pick = this.picker();
    if (pick !== before && pick >= 0) { this.reserveChoice(); if (pick !== i) this.tell([this.uidOf(pick)!], 'À toi de choisir la carte', `${this.nameOf(before)} ne rejoue pas. Choisis la carte de la revanche.`); }
    if (this.humans().length - r.out.length < 2) r.until = null;
    this.put('meta', m); await this.arm(); await this.publish(); return this.packet(uid);
  }
  private launching = false;
  /** Lance la revanche : mêmes réglages, mêmes joueurs, mêmes IA, nouvelle carte. */
  async rematch(uid: string, map: unknown): Promise<Res<Packet>> {
    const i = this.seatOf(uid), m = this.meta; if (i < 0 || m!.status !== 'over') return err('Cette partie n’est pas finie.', 409);
    const r = this.next; if (r.code) return this.packet(uid);
    if (this.launching) return err('La revanche se lance. Réessaie dans un instant.', 409);
    if (!isMap(map)) return err('Carte inconnue.');
    if (!this.rematchInfo(i).can) return err(`C’est à ${this.nameOf(this.picker())} de choisir la carte.`, 403);
    this.launching = true;
    try {
      const hub = this.env.HUB.getByName('hub'), code = newCode(), slot = await hub.reserve(uid, code); if ('error' in slot) return slot;
      const ids = m!.seats.map((_, k) => this.uidOf(k)), known = await hub.people(ids.flatMap((x) => (x ? [x] : [])));
      let at = 0; const seats = m!.seats.flatMap((x, k): SeatRow[] => {
        if (!ids[k]) return [{ uid: null, name: x.name, bot: true }];
        const u = known[at++]; return r.out.includes(k) || !u ? [] : [{ uid: u.id, name: u.name, bot: false, look: u.look }];
      });
      // Une place laissée libre disparaît, sauf s'il faut une IA pour avoir un adversaire.
      if (seats.length < 2) seats.push({ uid: null, name: BOT_NAMES[0], bot: true });
      await this.env.GAME.getByName(code).relaunch({ code, site: m!.site, host: uid, theme: m!.theme, settings: { ...m!.settings, creep: !!this.state!.settings.creep, mapId: map } as Meta['settings'], turnHours: m!.turnHours, status: 'lobby', seats, deadline: null, nudged: 0 });
      r.code = code; r.map = map; this.put('meta', m); await this.arm();
    } finally { this.launching = false; }
    await this.publish(); return this.packet(uid);
  }
  /** Côté nouvelle partie : elle démarre aussitôt, sans salle d'attente. */
  async relaunch(meta: Meta) {
    if (this.meta) return; this.meta = meta; await this.begin();
    const host = meta.seats.find((x) => x.uid === meta.host)?.name ?? '';
    this.tell(meta.seats.flatMap((x) => (x.uid && x.uid !== meta.host ? [x.uid] : [])), 'La revanche commence', `${host} a choisi la carte ${MAPS[meta.settings.mapId ?? DEFAULTS.mapId].name}. Donne tes premiers ordres.`);
  }

  // ---------- Historique ----------
  /** Inscrit le résultat dans l'annuaire. Sans effet si c'est déjà fait ; réessayé à la lecture en cas d'échec. */
  async record() {
    const m = this.meta, s = this.state; if (!m || !s || m.status !== 'over' || m.recorded) return;
    const rank = ranks(s), who = m.seats.map((x) => (x.bot ? x.quit?.uid ?? null : x.uid));
    const seats = m.seats.map((x, i) => ({ name: x.quit?.name ?? x.name, bot: x.bot && !x.quit, rank: rank[i], ...(x.look?.crest ? { crest: x.look.crest } : {}), color: x.color, ...(x.quit ? { quit: true } : {}) }));
    try {
      await this.env.HUB.getByName('hub').record({ code: m.code, solo: false, ended: m.ended ?? null, mode: m.settings.mode, map: s.settings.mapId, theme: m.theme, turns: s.turn, by: s.winBy ?? null, seats },
        who.flatMap((uid, i) => (uid ? [{ uid, seat: i, tally: this.film?.tally?.[i] ?? null }] : [])));
      m.recorded = true; this.put('meta', m);
    } catch (e) { console.error(JSON.stringify({ historique: String(e) })); }
  }
  /** Le film complet : réservé aux parties finies, sinon il percerait le brouillard. */
  archive(): Archive | null {
    if (this.meta?.status !== 'over' || !this.state) return null;
    const f = this.film ?? { from: this.state.turn, frames: [frameOf(this.state)], tally: null };
    return { map: this.state.settings.mapId, ...f };
  }
  /** Cette partie finie a-t-elle été enregistrée action par action ? Les plus anciennes n'ont que leur film des territoires. */
  hasReplay() { return this.over() && !!this.read<Start>('rec'); }
  /** Le replay complet, sans brouillard : pour les joueurs de la partie, et seulement une fois qu'elle est finie. */
  async replay(uid: string): Promise<Res<FullFilm>> {
    const me = this.seatOf(uid), m = this.meta, s = this.state; if (me < 0) return err('Tu ne joues pas dans cette partie.', 403);
    if (m!.status !== 'over' || !s) return err('Le replay s’ouvre à la fin de la partie.', 409);
    const start = this.read<Start>('rec'); if (!start) return err('Cette partie a été jouée avant l’arrivée du replay.', 404);
    return { ok: filmOf(s, start, this.recorded(start), m!.code, me, m!.seats.map((x) => ({ name: x.quit?.name ?? x.name, bot: x.bot && !x.quit, crest: x.look?.crest, color: x.color }))) };
  }
  /** Qui a attaqué qui, pour les statistiques de clan. null tant que la partie n'est pas finie : elles perceraient le brouillard. */
  duels(): GameDuels | null {
    const m = this.meta, s = this.state; if (!m || !s || m.status !== 'over') return null;
    const factions = s.players.map((p) => p.faction), start = this.read<Start>('rec'); if (!start) return { factions, from: null, duels: [], near: [] };
    return duelsOf({ ...start, turns: this.recorded(start), settings: s.settings }, factions, m.seats.map((x) => (x.quit ? Math.floor(x.quit.turn ?? 0) : x.bot ? null : 1e9)), this.auto);
  }
  private recorded(start: Start): Packed[][] { const out: Packed[][] = []; for (let t = start.from; t <= this.state!.turn; t++) { const x = this.read<Packed[]>('rec:' + t); if (!x) break; out.push(x); } return out; }
  /** Un joueur change de pseudo, de blason ou de couleur, ou ses places passent d'un invité à son compte. */
  async reseat(from: string, to: string, name: string, look: Look) {
    const m = this.meta; if (!m) return;
    const taken = from !== to && m.seats.some((x) => x.uid === to || x.quit?.uid === to); if (taken) return;
    const i = m.seats.findIndex((x) => x.uid === from && !x.bot);
    if (i >= 0 && m.status !== 'over') {
      // Partie d'avant les couleurs : chacun garde celle de sa place, puis on applique le changement.
      if (m.status === 'playing') recolor(m.seats.every((x) => x.color) ? this.colors() : assignColors(m.seats.map(() => undefined)), i, look.color, (k) => m.seats[k].bot).forEach((c, k) => { m.seats[k].color = c; });
      m.seats[i].name = name; m.seats[i].look = look;
    }
    for (const x of m.seats) { if (x.uid === from) x.uid = to; if (x.quit?.uid === from) x.quit.uid = to; }
    for (const x of m.invited ?? []) if (x.uid === from) { x.uid = to; x.name = name; }
    if (m.host === from) m.host = to;
    this.put('meta', m); await this.publish();
  }

  // ---------- Lecture et diffusion ----------
  async packet(uid: string): Promise<Res<Packet>> {
    const m = this.meta, me = this.seatOf(uid); if (!m) return err('Aucune partie avec ce code.', 404);
    if (m.status === 'over' && !m.recorded) await this.record();
    if (me < 0) return err('Tu ne joues pas dans cette partie.', 403);
    const s = this.state, view = s ? viewFor(s, me) : null, dressed = m.status === 'lobby' || m.seats.every((x) => x.color), colors = this.colors();
    return { ok: { code: m.code, status: m.status, theme: m.theme, me, host: m.host === uid, settings: view?.settings ?? ({ ...m.settings } as Settings),
      seats: m.seats.map((x, i) => ({ name: x.name, bot: x.bot && !x.quit?.watch, committed: x.bot || !!this.orders[i], ...(x.quit?.watch ? { quit: true } : {}), crest: x.look?.crest, ...(dressed ? { color: colors[i] } : {}) })), ...(m.status === 'lobby' ? { invited: (m.invited ?? []).map((x) => x.name) } : {}),
      view, orders: this.orders[me] ?? null, replay: this.replays?.[me] ?? null, deadline: m.deadline, turnHours: m.turnHours, ...(m.status === 'over' ? { rematch: this.rematchInfo(me), film: this.read<Start>('rec')?.from } : {}) } };
  }
  private async publish() {
    const m = this.meta!, r = m.rematch;
    const over = m.status === 'over', w = m.status === 'playing' ? this.waiting() : over && r && !r.code && r.until && Date.now() < r.until ? [this.picker()] : [];
    this.broadcast();
    await this.env.HUB.getByName('hub').update(m.code, { code: m.code, status: m.status, theme: m.theme, turn: this.state?.turn ?? 0, names: m.seats.filter((s) => s.name).map((s) => (over && s.quit?.name) || s.name), deadline: m.deadline, map: m.settings.mapId ?? DEFAULTS.mapId, mode: m.settings.mode }, m.seats.flatMap((s, i) => { const uid = over || s.quit?.watch ? this.uidOf(i) : s.bot ? null : s.uid; return uid ? [{ uid, waiting: w.includes(i) }] : []; }), m.status === 'lobby' ? m.invited ?? [] : []);
  }
  private tell(uids: string[], title: string, body: string) {
    const m = this.meta!;
    if (uids.length) this.ctx.waitUntil(this.env.HUB.getByName('hub').notify(uids, { title, body, url: '/g/' + m.code, tag: m.code }, m.site).catch((e) => console.error(JSON.stringify({ notif: String(e) }))));
  }
  private broadcast() { for (const ws of this.ctx.getWebSockets()) try { ws.send('maj'); } catch { /* socket fermé */ } }
  async fetch(req: Request): Promise<Response> {
    if (this.seatOf(req.headers.get('x-user') ?? '') < 0) return new Response(null, { status: 403 });
    const { 0: client, 1: server } = new WebSocketPair(); this.ctx.acceptWebSocket(server);
    return new Response(null, { status: 101, webSocket: client });
  }
  webSocketMessage() { /* les clients ne font qu'écouter */ }
  webSocketClose(ws: WebSocket, code: number) { try { ws.close(code === 1006 || code === 1005 ? 1000 : code); } catch { /* déjà fermé */ } }
}
