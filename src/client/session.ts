import { DEFAULTS, chooseFaction, createGame, isMap, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState, type Orders } from '../engine/engine';
import { addTally, frameOf, newTally, ranks, type Tally } from '../engine/results';
import { BOT_NAMES, cleanName, type SoloReport, type GameSummary, type ClanInvite, type Invite, type Me, type NewGame, type Packet, type Replay, type Theme } from '../engine/protocol';
import { filmOf, packTurn, startOf, type Film, type Packed, type Start } from '../engine/film';
import { chooseMissing } from '../ai/bot';
import { Minds } from '../ai/minds';
import { assignColors, recolor, type Look } from '../engine/look';
import { myLook } from './crest';
import { needMap } from './cartes';
import { early, forget } from './tot';
import { store } from './ui';

/** Une partie, locale ou en ligne : l'interface ne fait pas la différence. */
export interface Session {
  packet: Packet; local: boolean;
  onChange: () => void;
  commit(o: Orders): Promise<void>;
  uncommit(): Promise<void>;
  /** Choisit mon peuple, au premier tour. */
  choose(f: FactionId): Promise<void>;
  start?(): Promise<void>;
  resign(): Promise<void>;
  /** Lance la revanche sur cette carte ; rend son code, ou la partie solo prête à jouer. */
  rematch(map: string): Promise<string | Session>;
  /** Partie finie : tout ce qui s'est passé, sans brouillard. */
  film(): Promise<Film>;
  /** En ligne : ne pas jouer la revanche, ou changer d'avis. */
  sitOut?(out: boolean): Promise<void>;
  close(): void;
}

interface Saved { state: GameState; theme: Theme; names: string[]; /** blasons et couleurs des places (absents des parties d'avant) */ looks?: Look[]; replay: Replay | null; id: string; at: number; frames?: string[]; tally?: Tally[]; done?: boolean; /** jouée d'un bout à l'autre par les IA */ sim?: true }
/** Le replay d'une partie solo, rangé à part : s'il manque de place sur l'appareil, la partie elle-même n'est pas touchée. */
interface Reel extends Start { turns: Packed[][] }
const reel = (id: string) => store.get<Reel | null>('film:' + id, null);
export const localGames = (): Saved[] => store.get<Saved[]>('solo', []);

export class LocalSession implements Session {
  local = true; onChange = () => {}; packet!: Packet; private minds = new Minds(); private reel: Reel;
  constructor(private g: Saved, save = true) {
    // Un replay qui ne s'arrête pas juste avant le tour en cours a perdu des tours (mémoire pleine) : on repart d'ici.
    const r = reel(g.id), next = g.state.turn + (g.state.winner !== null ? 1 : 0); this.reel = r && r.from + r.turns.length === next ? r : { ...startOf(g.state), turns: [] }; if (save) this.refresh();
  }
  static async create(n: NewGame, name: string) { await needMap(isMap(n.mapId) ? n.mapId : DEFAULTS.mapId); return new LocalSession(LocalSession.draw(n, name)); }
  private static draw(n: NewGame, name: string): Saved {
    const seed = crypto.getRandomValues(new Int32Array(1))[0], count = Math.min(5, Math.max(2, n.players ?? 4));
    const state = createGame(count, seed, { ...(isMap(n.mapId) ? { mapId: n.mapId } : {}), mode: n.mode, fog: n.fog, factions: n.factions, creep: n.creep !== false });
    const mine = myLook(), looks = assignColors(Array.from({ length: count }, (_, i) => (i ? undefined : mine.color))).map((color, i): Look => ({ color, ...(!i && mine.crest ? { crest: mine.crest } : {}) }));
    return { state, looks, theme: n.theme, names: [name, ...BOT_NAMES.slice(0, count - 1)], replay: null, id: 'S' + Date.now().toString(36), at: Date.now(), frames: [frameOf(state)], tally: newTally(count) };
  }
  /** Une partie entière jouée par les IA, y compris à ma place, pour en voir le replay. Elle n'entre ni dans l'historique ni dans les statistiques. */
  static async simulate(n: NewGame, name: string, tell: (turn: number) => void, stop: () => boolean): Promise<LocalSession | null> {
    await needMap(isMap(n.mapId) ? n.mapId : DEFAULTS.mapId);
    for (;;) { // une partie qui s'enlise n'a pas de fin à montrer : on en lance une autre
      const g = LocalSession.draw(n, name); g.sim = true; g.done = true; const ses = new LocalSession(g, false);
      while (g.state.winner === null && g.state.turn <= 60) { tell(g.state.turn); await new Promise((ok) => setTimeout(ok)); if (stop()) return null; ses.step(null, true); }
      if (g.state.winner === null) continue;
      g.replay = null; store.set('film:' + g.id, ses.reel); ses.refresh(); return ses;
    }
  }
  static async open(id: string) { const map = localGames().find((x) => x.id === id)?.state.settings.mapId; if (!map) return null;
    await needMap(map); const g = localGames().find((x) => x.id === id); if (!g) return null; // relue après l'attente
    // Le blason ou la couleur ont pu changer depuis : l'IA qui avait cette couleur prend l'ancienne.
    const mine = myLook(), now = g.looks ?? assignColors(g.names.map(() => undefined)).map((color): Look => ({ color }));
    if (g.state.winner === null) g.looks = recolor(now.map((l) => l.color!), 0, mine.color, () => true).map((color, i) => (i ? { ...now[i], color } : { color, crest: mine.crest }));
    return new LocalSession(g);
  }
  private refresh() {
    const { state: s } = this.g;
    this.packet = {
      code: this.g.id, status: s.winner !== null ? 'over' : 'playing', theme: this.g.theme, me: 0, host: true, settings: s.settings,
      seats: this.g.names.map((name, i) => ({ name, bot: i > 0, committed: i > 0, ...this.g.looks?.[i] })),
      view: viewFor(s, 0), orders: null, replay: this.g.replay, deadline: null, turnHours: null, ...(s.winner !== null && this.reel.turns.length ? { film: this.reel.from } : {}),
    };
    this.g.at = Date.now();
    // Cinq parties, plus la dernière simulation : elle ne prend la place d'aucune partie jouée.
    const all = [this.g, ...localGames().filter((x) => x.id !== this.g.id)], sims = all.filter((x) => x.sim), keep = new Set([...all.filter((x) => !x.sim).slice(0, 5), ...sims.slice(0, 1)]);
    all.forEach((x) => { if (!keep.has(x)) store.set('film:' + x.id, null); }); store.set('solo', all.filter((x) => keep.has(x)));
  }
  private step(mine: Orders | null, auto = false) {
    const s = this.g.state, r = { rng: s.rng ^ 0x2545f491 }, rand = () => nextRandom(r); chooseMissing(s, rand); const before = viewFor(s, 0);
    const orders = s.players.map((p, i) => (!p.alive ? null : i === 0 && !auto ? sanitize(s, 0, mine) : sanitize(s, i, this.minds.orders(viewFor(s, i), rand, auto || s.players[0].alive))));
    const res = resolveTurn(s, orders); this.reel.turns.push(packTurn(s, res));
    this.g.state = res.state;
    this.g.frames?.push(frameOf(res.state)); if (this.g.tally) addTally(this.g.tally, res.all);
    this.g.replay = { turn: s.turn, owner: before.owner, armies: before.armies, creeps: before.creeps, events: res.seen[0] };
  }
  /** Garde le résultat pour l'historique du joueur ; il part dès qu'une session est ouverte. */
  private report(quit: boolean) {
    const { state: s, frames, tally, done } = this.g; if (done || !frames || !tally || import.meta.env.VITE_DEMO) return;
    this.g.done = true; const rank = ranks(s);
    const r: SoloReport = { id: this.g.id, ended: Date.now(), mode: s.settings.mode, theme: this.g.theme, turns: s.turn, by: s.winBy ?? null, seats: this.g.names.map((name, i) => ({ name, bot: i > 0, rank: rank[i], ...this.g.looks?.[i], ...(quit && i === 0 ? { quit: true } : {}) })), archive: { map: s.settings.mapId, from: 1, frames, tally } };
    store.set('soloDone', [...store.get<SoloReport[]>('soloDone', []), r].slice(-20)); void flushSolo();
  }
  async commit(o: Orders) {
    this.step(o);
    // Éliminé : les IA finissent entre elles, et le joueur revoit le tour où il est tombé.
    const last = this.g.replay; for (let k = 0; k < 60 && !this.g.state.players[0].alive && this.g.state.winner === null; k++) this.step(null);
    this.g.replay = last; store.set('film:' + this.g.id, this.reel); if (this.g.state.winner !== null || !this.g.state.players[0].alive) this.report(false);
    this.refresh(); this.onChange(); }
  async uncommit() {}
  /** Mêmes réglages et mêmes adversaires, sur une autre carte. */
  async rematch(map: string) {
    const { settings: s, players } = this.g.state;
    return LocalSession.create({ mapId: map, mode: s.mode, fog: s.fog, theme: this.g.theme, players: players.length, bots: players.length - 1, turnHours: null, factions: s.factions, creep: !!s.creep }, this.g.names[0]);
  }
  async film() { return filmOf(this.g.state, this.reel, this.reel.turns, this.g.id, 0, this.packet.seats); }
  async choose(f: FactionId) { if (chooseFaction(this.g.state, 0, f)) this.refresh(); this.onChange(); }
  async resign() { if (this.g.state.turn > 1 && this.g.state.winner === null) this.report(true); store.set('film:' + this.g.id, null); store.set('solo', localGames().filter((x) => x.id !== this.g.id)); }
  close() {}
}

// ---------- En ligne ----------
export class ApiError extends Error { constructor(m: string, public status = 0) { super(m); } }
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response; if (method !== 'GET') forget();
  try { r = await (method === 'GET' && early(path)) || await fetch('/api' + path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError('Pas de connexion. Réessaie dans un instant.'); }
  const j = (await r.json().catch(() => null)) as any;
  if (!r.ok) throw new ApiError(j?.error ?? 'Le serveur ne répond pas correctement.', r.status);
  return j as T;
}
let flushing = false;
/** Envoie les parties solo finies. Sans session ou sans réseau, elles attendent sur l'appareil. */
export async function flushSolo() {
  if (flushing) return; flushing = true;
  try {
    for (const r of store.get<SoloReport[]>('soloDone', [])) {
      const x = await fetch('/api/history', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(r) });
      if (!x.ok && x.status !== 400 && x.status !== 413) break;
      store.set('soloDone', store.get<SoloReport[]>('soloDone', []).filter((o) => o.id !== r.id));
    }
  } catch { /* on réessaiera à l'accueil */ } finally { flushing = false; }
}
/** Y a-t-il un serveur ? Faux dans la version de démonstration autonome. */
export async function serverUp(): Promise<{ up: boolean; me: Me | null }> {
  if (import.meta.env.VITE_DEMO) return { up: false, me: null };
  try { const r = await (early('/me') ?? fetch('/api/me')); if (!r.ok || !r.headers.get('content-type')?.includes('json')) return { up: false, me: null }; return { up: true, me: ((await r.json()) as { me: Me | null }).me }; }
  catch { return { up: false, me: null }; }
}
/** Le mot de passe ne quitte jamais l'appareil : seule une clé dérivée est envoyée. */
export async function deriveKey(name: string, password: string): Promise<string> {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('esur:' + cleanName(name).toLowerCase()), iterations: 600000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export const myGames = () => api<{ games: GameSummary[]; invites: Invite[]; clans: ClanInvite[]; requests: number }>('/games');

export class OnlineSession implements Session {
  local = false; onChange = () => {}; /** la partie est annulée, ou l'hôte nous a retiré du salon */ onGone = () => {}; private ws: WebSocket | null = null; private dead = false; private wait = 1000; private timer = 0;
  private constructor(public packet: Packet) { this.connect(); document.addEventListener('visibilitychange', this.wake); }
  static async open(code: string) { const p = await api<Packet>('/games/' + code); await needMap(p.settings.mapId); return new OnlineSession(p); }
  private wake = () => { if (!document.hidden && !this.dead) { this.pull(); if (!this.ws || this.ws.readyState > 1) this.connect(); } };
  private async pull() { try { this.set(await api<Packet>('/games/' + this.packet.code)); } catch (e) { const s = (e as ApiError).status; if (!this.dead && (s === 403 || s === 404)) this.onGone(); /* sinon on réessaiera à la reconnexion */ } }
  private set(p: Packet) { this.packet = p; this.onChange(); }
  private connect() {
    clearTimeout(this.timer);
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/games/${this.packet.code}/ws`);
    this.ws = ws;
    ws.onopen = () => { this.wait = 1000; };
    ws.onmessage = () => this.pull(); // le serveur signale un changement, le client relit sa propre vue
    ws.onclose = () => { if (this.dead || ws !== this.ws) return; this.timer = window.setTimeout(() => { this.pull(); this.connect(); }, this.wait); this.wait = Math.min(this.wait * 2, 60000); };
  }
  private act = async (path: string, method: string, body?: unknown) => this.set(await api<Packet>(`/games/${this.packet.code}${path}`, method, body));
  commit(o: Orders) { return this.act('/orders', 'PUT', { turn: this.packet.view!.turn, orders: o }); }
  uncommit() { return this.act('/orders', 'DELETE'); }
  choose(faction: FactionId) { return this.act('/faction', 'POST', { faction }); }
  start() { return this.act('/start', 'POST'); }
  resign() { return this.act('/resign', 'POST'); }
  async rematch(map: string) { await this.act('/rematch', 'POST', { map }); return this.packet.rematch!.code!; }
  film() { return api<Film>(`/games/${this.packet.code}/replay`); }
  sitOut(out: boolean) { return this.act('/rematch', 'POST', { out }); }
  close() { this.dead = true; clearTimeout(this.timer); this.ws?.close(); document.removeEventListener('visibilitychange', this.wake); }
}
