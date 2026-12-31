import { cleanLook, type Look } from '../engine/look';
import type { NewGame, SoloReport } from '../engine/protocol';
import type { GameDuels } from '../engine/duels';
import type { Game } from './game';
import type { Hub, User } from './hub';
import type { Res } from './res';
import { bearer } from './dynamon';
import { lost } from './lost';
export { Game } from './game';
export { Hub } from './hub';
export type { Res } from './res';

export interface Env { HUB: DurableObjectNamespace<Hub>; GAME: DurableObjectNamespace<Game>; ASSETS: Fetcher }

const COOKIE = 'esur';
const json = (v: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(v, { status, headers: { 'cache-control': 'no-store', ...headers } });
/** Réponses liées à un jeton Dynamon : jamais gardées par un intermédiaire. */
const secret = (v: unknown, status = 200, headers: Record<string, string> = {}) => json(v, status, { 'cache-control': 'private, no-store', ...headers });
const reply = <T>(r: Res<T>) => ('error' in r ? json({ error: r.error }, r.status) : json(r.ok));
export const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b as ArrayBuffer)].map((x) => x.toString(16).padStart(2, '0')).join('');
export const sha = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(6))].map((b) => ALPHA[b % ALPHA.length]).join('');

export default {
  async fetch(req, env): Promise<Response> {
    const url = new URL(req.url), path = url.pathname.replace(/^\/api/, '');
    if (!/^\/api(\/|$)/.test(url.pathname)) return lost(req, env, url);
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
  // Compteur lu par Dynamon : le joueur vient du jeton seul, jamais du cookie. Une panne remonte en 500, jamais en zéro.
  if (path === '/me/notifications' && M === 'GET') {
    const t = bearer(req.headers.get('authorization')), r = t ? await hub.dynamonCount(t) : { status: 401 as const };
    if ('ok' in r) return secret({ count: r.ok });
    return r.status === 429 ? secret({ error: 'Trop de lectures. Réessaie dans un instant.' }, 429, { 'retry-after': String(r.retry) }) : secret({ error: 'Jeton absent, invalide ou révoqué.' }, 401, { 'www-authenticate': 'Bearer' });
  }
  const token = (req.headers.get('cookie') ?? '').match(/(?:^|;\s*)esur=([a-f0-9]{64})/)?.[1], th = token ? await sha(token) : null;
  const cookie = (t: string, age: number) => `${COOKIE}=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${url.protocol === 'https:' ? '; Secure' : ''}`;
  const signIn = async (f: (h: string) => Promise<Res<{ me: unknown }>>) => {
    const t = hex(crypto.getRandomValues(new Uint8Array(32))), r = await f(await sha(t));
    return 'error' in r ? reply(r) : json(r.ok, 200, { 'set-cookie': cookie(t, 31536000) });
  };
  const ip = req.headers.get('cf-connecting-ip') ?? 'local';

  if (path === '/guest' && M === 'POST') return signIn((h) => hub.guest(String(body.name ?? ''), h, ip));
  const adopt = async (h: string) => {
    // Le joueur jouait en invité sur cet appareil : ses parties et son historique rejoignent son compte.
    const guest = body.adopt === true && th ? await hub.auth(th) : null, to = guest && !guest.account ? await hub.auth(h) : null;
    if (guest && to) for (const code of await hub.absorb(guest.id, to.id)) await env.GAME.getByName(code).reseat(guest.id, to.id, to.name, to.look).catch((e) => console.error(JSON.stringify({ rattachement: code, erreur: String(e) })));
  };
  if (path === '/login' && M === 'POST') return signIn(async (h) => { const r = await hub.login(String(body.name ?? ''), String(body.key ?? ''), h, ip); if ('ok' in r) await adopt(h); return r; });
  if (path === '/reset' && M === 'POST') return signIn(async (h) => { const r = await hub.reset(String(body.name ?? ''), String(body.code ?? ''), String(body.key ?? ''), h, ip); if ('ok' in r) await adopt(h); return r; });
  if (path === '/logout' && M === 'POST') { if (th) await hub.logout(th); return json({}, 200, { 'set-cookie': cookie('', 0) }); }
  const user: User | null = th ? await hub.auth(th) : null;
  if (path === '/me' && M === 'GET') return json({ me: user && { name: user.name, account: user.account, ...user.look } });
  /** Les parties en cours affichent le nouveau nom, le nouveau blason et la nouvelle couleur. */
  const refresh = async (u: User, name: string, look: Look) => { if (name !== u.name || look.crest !== u.look.crest || look.color !== u.look.color) for (const code of await hub.activeOf(u.id)) await env.GAME.getByName(code).reseat(u.id, u.id, name, look).catch((e) => console.error(JSON.stringify({ pseudo: code, erreur: String(e) }))); };
  if (path === '/register' && M === 'POST') {
    if (!user) return signIn((h) => hub.register(null, String(body.name ?? ''), String(body.key ?? ''), cleanLook(body), h, ip));
    const r = await hub.register(user.id, String(body.name ?? user.name), String(body.key ?? ''), cleanLook(body), th!, ip); if ('ok' in r) await refresh(user, r.ok.me.name, cleanLook(r.ok.me));
    return reply(r);
  }
  if (!user) return json({ error: 'Choisis d’abord un pseudo.' }, 401);

  if (path === '/me' && M === 'PUT') {
    const r = await hub.edit(user.id, th!, { name: String(body.name ?? ''), key: String(body.key ?? ''), newKey: String(body.newKey ?? '') });
    if ('ok' in r) await refresh(user, r.ok.me.name, user.look);
    return reply(r);
  }
  if (path === '/me/dynamon-token') {
    if (!user.account) return secret({ error: 'Crée d’abord un compte.' }, 403);
    if (M === 'GET') return secret(await hub.dynamonState(user.id));
    // Un navigateur annonce toujours son origine ici ; une origine différente est déjà refusée plus haut.
    if (origin === null) return secret({ error: 'Origine refusée' }, 403);
    if (M === 'POST') return secret({ token: await hub.dynamonCreate(user.id) }, 201);
    if (M === 'DELETE') { await hub.dynamonRevoke(user.id); return new Response(null, { status: 204, headers: { 'cache-control': 'private, no-store' } }); }
  }
  if (path === '/look' && M === 'PUT') {
    const look = await hub.setLook(user.id, cleanLook(body)); await refresh(user, user.name, look);
    return json({ me: { name: user.name, account: user.account, ...look } });
  }
  if (path === '/recovery' && M === 'POST') return reply(await hub.renewRecovery(user.id, String(body.key ?? '')));
  if (path === '/logout-others' && M === 'POST') return json({ count: await hub.logoutOthers(user.id, th!) });
  if (path === '/profile' && M === 'GET') {
    // Parties finies avant l'arrivée de l'historique, ou dont l'inscription a échoué.
    for (const code of await hub.unrecorded(user.id)) await env.GAME.getByName(code).record();
    return json(await hub.profile(user.id));
  }
  if (path === '/ranking' && M === 'GET') return json({ players: await hub.ranking(user.id) });
  const player = path.match(/^\/players\/([a-f0-9]{16})$/);
  if (player && M === 'GET') { const p = await hub.publicProfile(user.id, player[1]); return p ? json(p) : json({ error: 'Ce joueur n’existe pas.' }, 404); }
  if (path === '/history' && M === 'GET') return json(await hub.history(user.id, url.searchParams.get('scope') ?? 'tous', url.searchParams.get('before') ?? ''));
  if (path === '/history' && M === 'POST') return reply(await hub.recordSolo(user.id, body as SoloReport));
  const past = path.match(/^\/history\/(\d{1,12})$/);
  if (past && M === 'GET') {
    const r = await hub.pastGame(user.id, Number(past[1])); if (!r) return json({ error: 'Partie introuvable dans ton historique.' }, 404);
    const game = r.game.code ? env.GAME.getByName(r.game.code) : null;
    return json({ game: r.game, archive: r.archive ?? (await game?.archive()) ?? null, replay: !!(await game?.hasReplay()) });
  }
  if (path === '/inbox' && M === 'GET') return json(await hub.inbox(user.id));
  if (path === '/push/key' && M === 'GET') return json({ key: await hub.pushKey() });
  if (path === '/push' && M === 'POST') return reply(await hub.subscribe(user.id, String(body.endpoint ?? '')));
  if (path === '/push' && M === 'DELETE') { await hub.unsubscribe(user.id, String(body.endpoint ?? '')); return json({}); }
  if (path === '/waiting' && M === 'GET') return json({ waiting: await hub.waitingOf(user.id) });
  if (path === '/games' && M === 'GET') return json({ games: await hub.gamesOf(user.id), invites: await hub.invitesOf(user.id), clans: await hub.clanInvites(user.id), requests: await hub.requestsOf(user.id) });
  if (path === '/friends' && M === 'GET') return json(await hub.friendsOf(user.id));
  if (path === '/friends' && M === 'POST') return reply(await hub.addFriend(user, { name: body.name, id: body.id, link: body.link }, url.origin));
  const friend = path.match(/^\/friends\/([a-f0-9]{16})$/);
  if (friend && M === 'DELETE') { await hub.removeFriend(user.id, friend[1]); return json({}); }
  const stats = path.match(/^\/clans\/([a-f0-9]{16})\/stats$/);
  if (stats && M === 'GET') {
    // Chaque partie n'est relue qu'une fois ; au-delà de vingt, la page redemande la suite.
    const todo = await hub.clanMissing(stats[1], user.id); if ('error' in todo) return reply(todo);
    const batch = todo.ok.slice(0, 20), read = await Promise.all(batch.map(async (code) => { try { const duels = (await env.GAME.getByName(code).duels()) as GameDuels | null; return duels ? [{ code, duels }] : []; } catch (e) { console.error(JSON.stringify({ duels: code, erreur: String(e) })); return []; } }));
    if (read.flat().length) await hub.saveDuels(read.flat());
    return reply(await hub.clanStats(stats[1], user.id, todo.ok.length > batch.length && read.flat().length > 0));
  }
  if (path === '/clans' && M === 'GET') return json(await hub.clansOf(user.id));
  if (path === '/clans' && M === 'POST') return reply(await hub.clanAct(user.id, 'create', null, body));
  if (path === '/clans/join' && M === 'POST') return reply(await hub.clanAct(user.id, 'link', null, body));
  const clan = path.match(/^\/clans\/([a-f0-9]{16})(?:\/(invite|join|leave|members)(?:\/([a-f0-9]{16}))?)?$/);
  if (clan) {
    const act = ({ 'PUT ': 'edit', 'POST invite': 'invite', 'DELETE invite': 'decline', 'POST join': 'join', 'POST leave': 'leave', 'PUT members': 'admin', 'DELETE members': 'remove' } as Record<string, string>)[`${M} ${clan[2] ?? ''}`];
    if (M === 'GET' && !clan[2]) return reply(await hub.clan(clan[1], user.id));
    if (act) return reply(await hub.clanAct(user.id, act, clan[1], body, clan[3]));
  }
  if (path === '/games' && M === 'POST') {
    const code = newCode(), slot = await hub.reserve(user.id, code);
    return 'error' in slot ? reply(slot) : reply(await env.GAME.getByName(code).create(code, user, body as NewGame, url.origin, await hub.invitable(user.id, body.friends)));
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
    case 'GET replay': return reply(await game.replay(user.id));
    case 'POST join': return reply(await game.join(user));
    case 'POST invite': return reply(await game.invite(user, await hub.invitable(user.id, body.friends)));
    case 'DELETE invite': return reply(await game.decline(user));
    case 'POST leave': return reply(await game.leave(user.id));
    case 'POST bot': return reply(await game.addBot(user.id));
    case 'POST remove': return reply(await game.remove(user.id, Number(body.seat), String(body.name ?? '')));
    case 'POST start': return reply(await game.start(user.id));
    case 'POST faction': return reply(await game.faction(user.id, body.faction));
    case 'PUT orders': return reply(await game.commit(user.id, Number(body.turn), body.orders));
    case 'DELETE orders': return reply(await game.uncommit(user.id));
    case 'POST rematch': return reply(typeof body.out === 'boolean' ? await game.sitOut(user.id, body.out) : await game.rematch(user.id, body.map));
    case 'POST resign': return reply(await game.resign(user.id));
  }
  return json({ error: 'Introuvable' }, 404);
}
