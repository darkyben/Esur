import { expect, it } from 'vitest';
import { lost } from '../src/worker/lost';

const env = { ASSETS: { fetch: async (r: Request) => new Response('page ' + new URL(r.url).pathname) } } as any;
const ask = async (path: string) => lost(new Request('https://jeu.test' + path), env, new URL('https://jeu.test' + path));

it('une page du jeu reçoit la page d’accueil', async () => {
  for (const p of ['/g/ABC234', '/profil', '/profil/partie/3', '/clan/0123456789abcdef/stats']) { const r = await ask(p); expect(r.status).toBe(200); expect(await r.text()).toBe('page /'); }
});
it('un fichier absent répond 404 et n’est jamais gardé en cache', async () => {
  for (const p of ['/assets/index-vieux.js', '/assets/x', '/icones/rien.webp', '/favicon.ico']) { const r = await ask(p); expect(r.status).toBe(404); expect(r.headers.get('cache-control')).toBe('no-store'); }
});
