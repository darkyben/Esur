/* Ce qui part avant le code du jeu, pour que la première image soit la bonne : voir `early` dans vite.config.ts. */
declare global { interface Window { __tot?: Record<string, Promise<Response>> } }

/** La réponse déjà demandée par la page, une seule fois et seulement au démarrage. */
export function early(path: string): Promise<Response> | undefined {
  const r = performance.now() < 15_000 ? window.__tot?.[path] : undefined;
  if (window.__tot) delete window.__tot[path];
  return r;
}
/** Une action du joueur rend ces réponses périmées. */
export const forget = () => { window.__tot = undefined; };

/** Vrai dès que `p` aboutit, ou après `ms` : une attente ne bloque jamais l'affichage. */
export const atMost = (ms: number, p: Promise<unknown>) => Promise.race([p.catch(() => {}), new Promise((ok) => setTimeout(ok, ms))]);

const FONTS = ['500 16px "Barlow Semi Condensed"', '700 16px "Barlow Semi Condensed"', '700 16px "Aleo"'];
/** Les polices et ces images, prêtes à être dessinées d'un coup avec la page. */
export const ready = (images: string[]) => atMost(700, Promise.allSettled([...FONTS.map((f) => document.fonts.load(f)), ...images.map((src) => { const i = new Image(); i.src = src; return i.decode(); })]));
