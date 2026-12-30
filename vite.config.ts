import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `VITE_DEMO=1 vite build` produit une page autonome (solo contre l'IA), sans serveur.
const demo = !!process.env.VITE_DEMO;
const demoHead = { name: 'demo-head', transformIndexHtml: (html: string) => html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('</title>', '</title>\n<meta name="claude:search" content="LASTOMBÉ, jeu de conquête de territoires sur une carte de Bretagne, proche de Risk ou war.app. On planifie des ordres secrets, puis tout se résout en même temps. Partie solo contre des IA, univers fantastique ou spatial, trois collines à tenir pour gagner.">') };
/** L'heure de construction, dans la page : l'app installée la compare à la sienne (src/client/update.ts). */
const version = { name: 'version', transformIndexHtml: (html: string) => html.replace('</title>', `</title>\n<meta name="version" content="${Date.now()}">`) };
/** Ce que tout écran affiche dès sa première image part avec la page, sans attendre le style ni le code : les polices, le logo et les premières réponses du serveur (src/client/tot.ts). */
const early: Plugin = { name: 'early', transformIndexHtml: { order: 'post', handler(html, ctx) {
  const files = Object.keys(ctx.bundle ?? {}), find = (part: string) => { const f = files.find((x) => x.includes(part)); if (!f) throw new Error('Fichier à précharger introuvable : ' + part); return '/' + f; };
  if (!files.length) return html;
  const fonts = ['barlow-semi-condensed-latin-500', 'barlow-semi-condensed-latin-700', 'aleo-latin-700'].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="${find(f)}">`);
  fonts.push(`<link rel="preload" as="image" href="${find('/cadre-')}">`); // le cadre des panneaux, trop répété dans le style pour y être copié
  const script = `<script>
(function () {
  var home = location.pathname === '/', known = false, tot = window.__tot = {};
  try { known = !!localStorage.getItem('esur:look'); } catch (_) {}
  (home && known ? ['/me', '/games', '/clans'] : ['/me']).forEach(function (p) { tot[p] = fetch('/api' + p); tot[p].catch(function () {}); });
  function image(set) { var l = document.createElement('link'); l.rel = 'preload'; l.as = 'image'; set(l); document.head.append(l); }
  if (home) {
    ['carte-campagne', 'casque-etendards', 'coffre'].forEach(function (x) { image(function (l) { l.href = '/icones/' + x + '.webp'; }); });
    image(function (l) { l.imageSrcset = '${find('logo-720')} 720w, ${find('logo-1200')} 1200w'; l.imageSizes = '(max-width: 640px) 100vw, 600px'; l.fetchPriority = 'high'; });
  }
})();
</script>`;
  return html.replace('</title>', `</title>\n${fonts.join('\n')}\n${script}`);
} } };
/** Les icônes du menu sont dans la feuille de style : elles s'affichent avec elle, jamais après. */
const inline = (file: string) => (/fantasy\/glyphe-[a-z]+\.webp$/.test(file) ? true : undefined);
/** Le moteur du jeu démarre sans carte : chacune est un fichier, chargé à la demande par src/client/cartes.ts. Leur outil commun est à part,
 *  pour que ces fichiers ne dépendent pas du code et restent en cache d'une mise en ligne à l'autre. */
const noMaps: Plugin = { name: 'cartes', apply: 'build', enforce: 'pre', resolveId(id, from) { return id === './maps/all' && from?.endsWith('/engine/engine.ts') ? this.resolve('./maps/none', from) : null; } };
const maps = { codeSplitting: { groups: [{ name: 'grande', test: /src\/engine\/maps\/grande\.ts/ }] } };
export default defineConfig({ plugins: demo ? [demoHead, viteSingleFile()] : [version, early, noMaps], publicDir: demo ? false : 'public', build: { outDir: demo ? 'dist-demo' : 'dist', target: 'es2022', chunkSizeWarningLimit: demo ? 1000 : 500, ...(demo ? {} : { assetsInlineLimit: inline, rolldownOptions: { output: maps } }) } });
