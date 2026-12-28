import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
// `VITE_DEMO=1 vite build` produit une page autonome (solo contre l'IA), sans serveur.
const demo = !!process.env.VITE_DEMO;
const demoHead = { name: 'demo-head', transformIndexHtml: (html: string) => html.replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g, '').replace('</title>', '</title>\n<meta name="claude:search" content="LASTOMBÉ, jeu de conquête de territoires sur une carte de Bretagne, proche de Risk ou war.app. On planifie des ordres secrets, puis tout se résout en même temps. Partie solo contre des IA, univers fantastique ou spatial, trois collines à tenir pour gagner.">') };
/** L'heure de construction, dans la page : l'app installée la compare à la sienne (src/client/update.ts). */
const version = { name: 'version', transformIndexHtml: (html: string) => html.replace('</title>', `</title>\n<meta name="version" content="${Date.now()}">`) };
export default defineConfig({ plugins: demo ? [demoHead, viteSingleFile()] : [version], publicDir: demo ? false : 'public', build: { outDir: demo ? 'dist-demo' : 'dist', target: 'es2022', chunkSizeWarningLimit: 900 } });
