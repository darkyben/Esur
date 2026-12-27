import { DurableObject } from 'cloudflare:workers';
import { DEFAULTS, FACTIONS, createGame, isMap, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState, type Orders, type Settings } from '../engine/engine';
import { addTally, frameOf, newTally, ranks, type Tally } from '../engine/results';
import { type Archive, BOT_NAMES, TURN_HOURS, type NewGame, type Packet, type Replay, type Theme } from '../engine/protocol';
import { botOrders } from '../ai/bot';
import { genomeFor } from '../ai/genomes';
import type { Env, Res } from './index';
import type { User } from './hub';

interface SeatRow { uid: string | null; name: string; bot: boolean; faction: FactionId; /** celui qui a abandonné cette place */ quit?: { uid: string; name: string } }
interface Film { from: number; frames: string[]; tally: Tally[] | null }
interface Meta { code: string; site: string; host: string; theme: Theme; settings: Pick<Settings, 'mode' | 'fog' | 'factions'> & Partial<Pick<Settings, 'mapId'>>; turnHours: number | null; status: Packet['status']; seats: SeatRow[]; deadline: number | null; nudged: number; ended?: number; /** le résultat est dans l'annuaire */ recorded?: boolean }
const err = (error: string, status = 400) => ({ error, status });
const isFaction = (f: unknown): f is FactionId => typeof f === 'string' && f !== 'aucun' && Object.hasOwn(FACTIONS, f);
const FLIST = (Object.keys(FACTIONS) as FactionId[]).filter((f) => f !== 'aucun');
const rand32 = () => crypto.getRandomValues(new Int32Array(1))[0];

/** Une partie = un objet durable. Lui seul connaît l'état complet ; les clients ne reçoivent que leur vue. */
export class Game extends DurableObject<Env> {
  private meta: Meta | null; private state: GameState | null; private orders: Record<number, Orders>; private replays: Replay[] | null; private film: Film | null;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
    const get = <T>(k: string): T | null => { const r = ctx.storage.sql.exec<{ v: string }>('SELECT v FROM kv WHERE k = ?', k).toArray()[0]; return r ? JSON.parse(r.v) : null; };
    this.meta = get('meta'); this.state = get('state'); this.orders = get('orders') ?? {}; this.replays = get('replays'); this.film = get('film');
  }
  private put(k: string, v: unknown) { this.ctx.storage.sql.exec('INSERT OR REPLACE INTO kv VALUES (?, ?)', k, JSON.stringify(v)); }
  private seatOf(uid: string) { return this.meta?.seats.findIndex((s) => s.uid === uid && !s.bot) ?? -1; }
  /** Humains encore en jeu qui n'ont pas validé. */
  private waiting() { return this.meta!.seats.flatMap((s, i) => (!s.bot && this.state?.players[i].alive && !this.orders[i] ? [i] : [])); }

  // ---------- Avant la partie ----------
  async create(code: string, user: User, n: NewGame, site: string): Promise<Res<Packet>> {
    if (this.meta) return err('Réessaie.', 409);
    const players = Number(n.players), bots = Number(n.bots);
    if (!Number.isInteger(players) || players < 2 || players > 5 || !Number.isInteger(bots) || bots < 0 || bots > players - 1) return err('Nombre de joueurs invalide.');
    const settings = { mapId: isMap(n.mapId) ? n.mapId : DEFAULTS.mapId, mode: n.mode === 'conquete' ? 'conquete' : 'collines', fog: n.fog === 'leger' || n.fog === 'aucun' ? n.fog : 'normal', factions: !!n.factions, creep: !!n.creep } as const;
    const seats: SeatRow[] = Array.from({ length: players }, (_, i) => i === 0 ? { uid: user.id, name: user.name, bot: false, faction: settings.factions ? (isFaction(n.faction) ? n.faction : 'voile') : 'aucun' }
      : i >= players - bots ? { uid: null, name: BOT_NAMES[i - 1], bot: true, faction: 'aucun' } : { uid: null, name: '', bot: false, faction: 'aucun' });
    this.meta = { code, site, host: user.id, theme: n.theme === 'spatial' ? 'spatial' : 'fantastique', settings, turnHours: TURN_HOURS.includes(Number(n.turnHours)) ? Number(n.turnHours) : null, status: 'lobby', seats, deadline: null, nudged: 0 };
    this.put('meta', this.meta); await this.publish(); return this.packet(user.id);
  }
  async join(user: User): Promise<Res<true>> {
    const m = this.meta; if (!m) return err('Aucune partie avec ce code.', 404);
    if (this.seatOf(user.id) >= 0) return { ok: true };
    if (m.status !== 'lobby') return err('Cette partie a déjà commencé.', 409);
    const seat = m.seats.find((s) => !s.uid && !s.bot); if (!seat) return err('Cette partie est complète.', 409);
    seat.uid = user.id; seat.name = user.name; if (m.settings.factions) seat.faction = FLIST[m.seats.indexOf(seat) % FLIST.length];
    this.put('meta', m); await this.publish();
    if (m.host !== user.id) this.tell([m.host], `${user.name} a rejoint ta partie`, 'Lance-la quand tout le monde est là.');
    return { ok: true };
  }
  async faction(uid: string, f: unknown): Promise<Res<Packet>> {
    const i = this.seatOf(uid); if (i < 0 || this.meta!.status !== 'lobby' || !this.meta!.settings.factions || !isFaction(f)) return err('Choix impossible.');
    this.meta!.seats[i].faction = f; this.put('meta', this.meta); this.broadcast(); return this.packet(uid);
  }
  async start(uid: string): Promise<Res<Packet>> {
    const m = this.meta; if (!m || m.host !== uid) return err('Seul le créateur peut lancer la partie.', 403);
    if (m.status !== 'lobby') return this.packet(uid);
    const used = new Set(m.seats.map((s) => s.name));
    for (const s of m.seats) { if (!s.uid && !s.bot) { s.bot = true; s.name = BOT_NAMES.find((b) => !used.has(b)) ?? 'IA'; used.add(s.name); } if (s.bot && m.settings.factions) s.faction = FLIST[Math.abs(rand32()) % FLIST.length]; }
    this.state = createGame(m.seats.length, rand32(), m.settings, m.seats.map((s) => s.faction));
    this.film = { from: 1, frames: [frameOf(this.state)], tally: newTally(m.seats.length) }; this.put('film', this.film);
    m.status = 'playing'; await this.arm();
    this.put('state', this.state); this.put('meta', m); await this.publish();
    this.tell(m.seats.flatMap((s) => (s.uid && s.uid !== uid ? [s.uid] : [])), 'La partie commence', 'Donne tes premiers ordres.');
    return this.packet(uid);
  }

  // ---------- Tours ----------
  async commit(uid: string, turn: number, raw: unknown): Promise<Res<Packet>> {
    const i = this.seatOf(uid), s = this.state; if (i < 0 || !s || this.meta!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    if (turn !== s.turn) return err('Ce tour est déjà résolu.', 409);
    if (!s.players[i].alive) return err('Tu es éliminé.', 403);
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
  async resign(uid: string): Promise<Res<Packet>> {
    const i = this.seatOf(uid), m = this.meta; if (i < 0 || m!.status !== 'playing') return err('Tu ne joues pas dans cette partie.', 403);
    const p = await this.packet(uid);
    m!.seats[i] = { ...m!.seats[i], bot: true, uid: null, name: m!.seats[i].name + ' (IA)', quit: { uid, name: m!.seats[i].name } }; delete this.orders[i];
    this.put('meta', m); this.put('orders', this.orders);
    if (!this.waiting().length) await this.resolve(); else await this.publish();
    return p;
  }
  private async arm() {
    const m = this.meta!; m.deadline = m.turnHours && m.status === 'playing' ? Date.now() + m.turnHours * 3600e3 : null;
    if (m.deadline) await this.ctx.storage.setAlarm(m.deadline); else await this.ctx.storage.deleteAlarm();
  }
  /** Échéance : l'IA joue le tour des absents, qui gardent leur place. */
  async alarm() { const m = this.meta; if (m?.status !== 'playing' || !m.deadline) return; if (Date.now() < m.deadline - 1000) return void (await this.ctx.storage.setAlarm(m.deadline)); await this.resolve(); }

  private step(watch: boolean) {
    const m = this.meta!, s = this.state!, r = { rng: rand32() }, rand = () => nextRandom(r), before = s.players.map((_, p) => viewFor(s, p));
    const all = s.players.map((p, i) => (!p.alive ? null : this.orders[i] ?? sanitize(s, i, botOrders(before[i], genomeFor(m.settings.mode), rand))));
    const res = resolveTurn(s, all, watch);
    if (watch) this.replays = res.seen.map((events, p) => ({ turn: s.turn, owner: before[p].owner, armies: before[p].armies, events }));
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
    if (this.state!.winner !== null) { m.status = 'over'; m.ended = Date.now(); }
    await this.arm();
    this.ctx.storage.transactionSync(() => { this.put('state', this.state); this.put('orders', this.orders); this.put('replays', this.replays); this.put('film', this.film); this.put('meta', m); });
    await this.record();
    await this.publish();
    const uids = m.seats.flatMap((s) => (s.uid && !s.bot ? [s.uid] : []));
    if (m.status === 'over') this.tell(uids, 'La partie est terminée', `${m.seats[this.state!.winner!].name} l’emporte. Viens voir la fin.`);
    else this.tell(uids, `Tour ${turn} résolu`, 'Viens voir la résolution et donner tes ordres.');
  }

  // ---------- Historique ----------
  /** Inscrit le résultat dans l'annuaire. Sans effet si c'est déjà fait ; réessayé à la lecture en cas d'échec. */
  async record() {
    const m = this.meta, s = this.state; if (!m || !s || m.status !== 'over' || m.recorded) return;
    const rank = ranks(s), who = m.seats.map((x) => (x.bot ? x.quit?.uid ?? null : x.uid));
    const seats = m.seats.map((x, i) => ({ name: x.quit?.name ?? x.name, bot: x.bot && !x.quit, rank: rank[i], ...(x.quit ? { quit: true } : {}) }));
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
  /** Un joueur change de pseudo, ou ses places passent d'un invité à son compte. */
  async reseat(from: string, to: string, name: string) {
    const m = this.meta; if (!m) return;
    const taken = from !== to && m.seats.some((x) => x.uid === to || x.quit?.uid === to); if (taken) return;
    for (const x of m.seats) { if (x.uid === from) { x.uid = to; if (m.status !== 'over') x.name = name; } if (x.quit?.uid === from) x.quit.uid = to; }
    if (m.host === from) m.host = to;
    this.put('meta', m); await this.publish();
  }

  // ---------- Lecture et diffusion ----------
  async packet(uid: string): Promise<Res<Packet>> {
    const m = this.meta, me = this.seatOf(uid); if (!m) return err('Aucune partie avec ce code.', 404);
    if (m.status === 'over' && !m.recorded) await this.record();
    if (me < 0) return err('Tu ne joues pas dans cette partie.', 403);
    const s = this.state, view = s ? viewFor(s, me) : null;
    return { ok: { code: m.code, status: m.status, theme: m.theme, me, host: m.host === uid, settings: view?.settings ?? ({ ...m.settings } as Settings),
      seats: m.seats.map((x, i) => ({ name: x.name, bot: x.bot, faction: x.faction, committed: x.bot || !!this.orders[i], ...(!x.uid && !x.bot ? { empty: true } : {}) })),
      view, orders: this.orders[me] ?? null, replay: this.replays?.[me] ?? null, deadline: m.deadline, turnHours: m.turnHours } };
  }
  private async publish() {
    const m = this.meta!, w = m.status === 'playing' ? this.waiting() : [];
    this.broadcast();
    await this.env.HUB.getByName('hub').update(m.code, { code: m.code, status: m.status, theme: m.theme, turn: this.state?.turn ?? 0, names: m.seats.filter((s) => s.name).map((s) => s.name), deadline: m.deadline }, m.seats.flatMap((s, i) => (s.uid && !s.bot ? [{ uid: s.uid, waiting: w.includes(i) }] : [])));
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
