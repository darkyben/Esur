import { createGame, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState, type Orders } from '../engine/engine';
import { BOT_NAMES, type GameSummary, type Me, type NewGame, type Packet, type Replay, type Theme } from '../engine/protocol';
import { botOrders } from '../ai/bot';
import { genomeFor } from '../ai/genomes';
import { store } from './ui';

/** Une partie, locale ou en ligne : l'interface ne fait pas la différence. */
export interface Session {
  packet: Packet; local: boolean;
  onChange: () => void;
  commit(o: Orders): Promise<void>;
  uncommit(): Promise<void>;
  start?(): Promise<void>;
  resign(): Promise<void>;
  close(): void;
}

interface Saved { state: GameState; theme: Theme; names: string[]; replay: Replay | null; id: string; at: number }
export const localGames = (): Saved[] => store.get<Saved[]>('solo', []);

export class LocalSession implements Session {
  local = true; onChange = () => {}; packet!: Packet;
  constructor(private g: Saved) { this.refresh(); }
  static create(n: NewGame, name: string) {
    const seed = crypto.getRandomValues(new Int32Array(1))[0], count = n.players;
    const pool: FactionId[] = ['voile', 'horde', 'bastion', 'moisson'];
    const fac: FactionId[] = Array.from({ length: count }, (_, i) => (i === 0 ? n.faction ?? 'aucun' : pool[(Math.abs(seed) + i) % 4]));
    const state = createGame(count, seed, { mode: n.mode, fog: n.fog, factions: n.factions }, fac);
    return new LocalSession({ state, theme: n.theme, names: [name, ...BOT_NAMES.slice(0, count - 1)], replay: null, id: 'S' + Date.now().toString(36), at: Date.now() });
  }
  static open(id: string) { const g = localGames().find((x) => x.id === id); return g ? new LocalSession(g) : null; }
  private refresh() {
    const { state: s } = this.g;
    this.packet = {
      code: this.g.id, status: s.winner !== null ? 'over' : 'playing', theme: this.g.theme, me: 0, host: true, settings: s.settings,
      seats: this.g.names.map((name, i) => ({ name, bot: i > 0, faction: s.players[i].faction, committed: i > 0 })),
      view: viewFor(s, 0), orders: null, replay: this.g.replay, deadline: null, turnHours: null,
    };
    this.g.at = Date.now();
    store.set('solo', [this.g, ...localGames().filter((x) => x.id !== this.g.id)].slice(0, 5));
  }
  private step(mine: Orders | null) {
    const s = this.g.state, r = { rng: s.rng ^ 0x2545f491 }, rand = () => nextRandom(r), before = viewFor(s, 0);
    const orders = s.players.map((p, i) => (!p.alive ? null : i === 0 ? sanitize(s, 0, mine) : sanitize(s, i, botOrders(viewFor(s, i), genomeFor(s.settings.mode), rand))));
    const res = resolveTurn(s, orders);
    this.g.state = res.state;
    this.g.replay = { turn: s.turn, owner: before.owner, armies: before.armies, events: res.seen[0] };
  }
  async commit(o: Orders) { this.step(o); this.refresh(); this.onChange(); }
  async uncommit() {}
  async resign() { store.set('solo', localGames().filter((x) => x.id !== this.g.id)); }
  close() {}
}

// ---------- En ligne ----------
export class ApiError extends Error {}
export async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch('/api' + path, { method, headers: body === undefined ? {} : { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) }); }
  catch { throw new ApiError('Pas de connexion. Réessaie dans un instant.'); }
  const j = (await r.json().catch(() => null)) as any;
  if (!r.ok) throw new ApiError(j?.error ?? 'Le serveur ne répond pas correctement.');
  return j as T;
}
/** Y a-t-il un serveur ? Faux dans la version de démonstration autonome. */
export async function serverUp(): Promise<{ up: boolean; me: Me | null }> {
  if (import.meta.env.VITE_DEMO) return { up: false, me: null };
  try { const r = await fetch('/api/me'); if (!r.ok || !r.headers.get('content-type')?.includes('json')) return { up: false, me: null }; return { up: true, me: ((await r.json()) as { me: Me | null }).me }; }
  catch { return { up: false, me: null }; }
}
/** Le mot de passe ne quitte jamais l'appareil : seule une clé dérivée est envoyée. */
export async function deriveKey(name: string, password: string): Promise<string> {
  const e = new TextEncoder(), k = await crypto.subtle.importKey('raw', e.encode(password), 'PBKDF2', false, ['deriveBits']);
  const b = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('esur:' + name.trim().toLowerCase()), iterations: 600000 }, k, 256);
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export const myGames = () => api<{ games: GameSummary[] }>('/games').then((r) => r.games);

export class OnlineSession implements Session {
  local = false; onChange = () => {}; private ws: WebSocket | null = null; private dead = false; private wait = 1000; private timer = 0;
  private constructor(public packet: Packet) { this.connect(); document.addEventListener('visibilitychange', this.wake); }
  static async open(code: string) { return new OnlineSession(await api<Packet>('/games/' + code)); }
  private wake = () => { if (!document.hidden && !this.dead) { this.pull(); if (!this.ws || this.ws.readyState > 1) this.connect(); } };
  private async pull() { try { this.set(await api<Packet>('/games/' + this.packet.code)); } catch { /* on réessaiera à la reconnexion */ } }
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
  start() { return this.act('/start', 'POST'); }
  resign() { return this.act('/resign', 'POST'); }
  close() { this.dead = true; clearTimeout(this.timer); this.ws?.close(); document.removeEventListener('visibilitychange', this.wake); }
}
