/**
 * Aucun fichier à cette adresse. Une page du jeu (/g/CODE, /profil…) reçoit index.html ; un fichier manquant, un vrai 404.
 * Sans ce 404, la page d'accueil serait gardée un an dans le navigateur à la place d'un script publié une minute trop tard (public/_headers).
 */
export function lost(req: Request, env: { ASSETS: { fetch(r: Request): Promise<Response> } }, url: URL): Response | Promise<Response> {
  if (/\.[^/]*$|^\/assets\//.test(url.pathname)) return new Response('Fichier introuvable', { status: 404, headers: { 'cache-control': 'no-store', 'content-type': 'text/plain; charset=utf-8' } });
  return env.ASSETS.fetch(new Request(new URL('/', url), { method: req.method === 'HEAD' ? 'HEAD' : 'GET', headers: req.headers }));
}
