import { h } from './ui';
import { filesOf, versionOf } from './version';

/* Une app installée reste ouverte en arrière-plan pendant des jours : sans ceci, elle garde le code du jour où elle a été lancée.
   La version est l'heure de construction, écrite dans index.html par vite.config.ts. Lire la page d'accueil ne coûte aucune requête de Worker. */
const EVERY = 60_000, IDLE = 60_000, RETRY = 60_000, SLOW = () => AbortSignal.timeout(15_000), KEY = 'esur:maj';
const mine = () => Number(document.querySelector<HTMLMetaElement>('meta[name=version]')?.content ?? 0);
let found = 0, checked = Date.now(), checking = false, touched = 0, woke = 0, calm = () => false, before = () => {};

/** La version en ligne si elle est plus récente et complète. Pendant une publication, l'ancienne et la nouvelle alternent : on attend que ses fichiers soient là. */
async function newer(): Promise<number> {
  try {
    const r = await fetch('/', { cache: 'no-store', signal: SLOW() }); if (!r.ok) return 0;
    const html = await r.text(), v = versionOf(html); if (v <= mine()) return 0;
    // Un fichier absent répond 404 (la page d'accueil avec un statut 200 avant le 2026-12-30).
    const ok = await Promise.all(filesOf(html).map(async (f) => { const x = await fetch(f, { signal: SLOW() }); return x.ok && !x.headers.get('content-type')?.includes('html'); }));
    return ok.every(Boolean) ? v : 0;
  } catch { return 0; }
}
/** Vrai si l'on peut recharger sans y être invité : jamais deux fois de suite pour la même version. */
function first() {
  try {
    const old = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { v: number; t: number } | null;
    if (old?.v === found && Date.now() - old.t < RETRY) return false;
    sessionStorage.setItem(KEY, JSON.stringify({ v: found, t: Date.now() })); return true;
  } catch { return false; }
}
const reload = () => { before(); location.reload(); };
const typing = () => [...document.querySelectorAll<HTMLInputElement>('input[type=text],input[type=password]')].some((i) => i.value);
function show() {
  if (document.querySelector('.maj')) return;
  document.documentElement.append(h('button', { class: 'maj', onclick: reload }, 'Nouvelle version, toucher pour actualiser')); // hors du body, que chaque page remplace
}
async function look() {
  if (document.hidden || checking) return;
  if (!found) { checking = true; checked = Date.now(); try { found = await newer(); } finally { checking = false; } }
  if (!found || document.hidden) return;
  const quiet = touched < woke || Date.now() - touched > IDLE; // pas encore touché depuis le retour dans l'app, ou laissé de côté
  if (quiet && calm() && !typing() && first()) return reload();
  show();
}
/** À un changement d'écran : applique la nouvelle version si elle est prête. Rend vrai si la page se recharge. */
export function renew(): boolean { if (!found || !first()) return false; reload(); return true; }

/** Garde l'app à jour : au retour dans l'app, puis chaque minute. `safe` dit si recharger maintenant ne ferait rien perdre. */
export function stayFresh(safe: () => boolean, keep: () => void) {
  if (!mine()) return; // démonstration ou serveur de développement
  calm = safe; before = keep; touched = Date.now();
  for (const e of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { woke = Date.now(); void look(); });
  setInterval(() => { if (found || Date.now() - checked >= EVERY) void look(); }, 5000);
}
