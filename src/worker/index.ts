import type { NewGame } from '../engine/protocol';
import type { Game } from './game';
import type { Hub, User } from './hub';
export { Game } from './game';
export { Hub } from './hub';

export interface Env { HUB: DurableObjectNamespace<Hub>; GAME: DurableObjectNamespace<Game> }
/** Résultat d'un appel aux objets durables : les erreurs prévues voyagent comme des données. */
export type Res<T> = { ok: T } | { error: string; status: number };

const COOKIE = 'esur';
const json = (v: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(v, { status, headers: { 'cache-control': 'no-store', ...headers } });
const reply = <T>(r: Res<T>) => ('error' in r ? json({ error: r.error }, r.status) : json(r.ok));
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ALPHA[b % ALPHA.length]).join('');

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url), path = url.pathname.replace(/^\/api/, '');
    try {
      return await handle(req, env, url, path);
    } catch (e) {
      console.error(JSON.stringify({ path, erreur: String(e) }));
      return json({ error: 'Erreur du serveur. Réessaie dans un instant.' }, 500);
    }
  },
} satisfies ExportedHandler<Env>;

async function handle(req: Request, env: Env, url: URL, path: string): Promise<Response> {
  const M = req.method, origin = req.headers.get('origin');
  // Une autre page ne peut ni agir au nom du joueur ni ouvrir de WebSocket.
  if ((M !== 'GET' || req.headers.get('upgrade')) && origin !== null && new URL(origin).host !== url.host) return json({ error: 'Origine refusée' }, 403);
  if (+(req.headers.get('content-length') ?? 0) > 50_000) return json({ error: 'Requête trop longue' }, 413);
  const body: any = M === 'GET' || M === 'DELETE' && !req.headers.get('content-type') ? {} : await req.json().catch(() => ({})) ?? {};
  const hub = env.HUB.getByName('hub');
  const token = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)esur=([a-f0-9]{64})/)?.[1], th = token ? await sha(token) : null;
  const cookie = (t: string, age: number) => `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`;
  const signIn = async (f: (h: string) => Promise<Res<{ me: unknown }>>) => {
    const t = hex(crypto.getRandomValues(new Uint8Array(32))), r = await f(await sha(t));
    return 'error' in r ? reply(r) : json(r.ok, 200, { 'set-cookie': cookie(t, 31536000) });
  };
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';

  if (path === '/guest' && M === 'POST') return signIn((h) => hub.guest(String(body.name ?? ''), h, ip));
  if (path === '/login' && M === 'POST') return signIn((h) => hub.login(String(body.name ?? ''), String(body.key ?? ''), h, ip));
  if (path === '/logout' && M === 'POST') { if (th) await hub.logout(th); return json({}, 200, { 'set-cookie': cookie('', 0) }); }
  const user: User | null = th ? await hub.auth(th) : null;
  if (path === '/me' && M === 'GET') return json({ me: user && { name: user.name, account: user.account } });
  if (!user) return json({ error: 'Choisis d’abord un pseudo.' }, 401);

  if (path === '/register' && M === 'POST') return reply(await hub.register(user.id, String(body.key ?? '')));
  if (path === '/inbox' && M === 'GET') return json(await hub.inbox(user.id));
  if (path === '/push/key' && M === 'GET') return json({ key: await hub.pushKey() });
  if (path === '/push' && M === 'POST') return reply(await hub.subscribe(user.id, String(body.endpoint ?? '')));
  if (path === '/push' && M === 'DELETE') { await hub.unsubscribe(user.id, String(body.endpoint ?? '')); return json({}); }
  if (path === '/games' && M === 'GET') return json({ games: await hub.gamesOf(user.id) });
  if (path === '/games' && M === 'POST') {
    const code = newCode(), slot = await hub.reserve(user.id, code);
    return 'error' in slot ? reply(slot) : reply(await env.GAME.getByName(code).create(code, user, body as NewGame, url.origin));
  }
  const m = path.match(/^\/games\/([A-Z0-9]{6})(?:\/(\w+))?$/);
  if (!m) return json({ error: 'Introuvable' }, 404);
  if (!(await hub.exists(m[1]))) return json({ error: 'Aucune partie avec ce code.' }, 404);
  const game = env.GAME.getByName(m[1]);
  switch (`${M} ${m[2] ?? ''}`) {
    case 'GET ': return reply(await game.packet(user.id));
    case 'GET ws': {
      if (req.headers.get('upgrade') !== 'websocket') return json({ error: 'WebSocket attendu' }, 426);
      const h = new Headers(req.headers); h.set('x-user', user.id);
      return game.fetch(new Request(req, { headers: h }));
    }
    case 'POST join': return reply(await game.join(user));
    case 'POST faction': return reply(await game.faction(user.id, body.faction));
    case 'POST start': return reply(await game.start(user.id));
    case 'PUT orders': return reply(await game.commit(user.id, Number(body.turn), body.orders));
    case 'DELETE orders': return reply(await game.uncommit(user.id));
    case 'POST resign': return reply(await game.resign(user.id));
  }
  return json({ error: 'Introuvable' }, 404);
}
