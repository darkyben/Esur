import { MAPS } from '../engine/engine';
import { MODE_NAMES, cleanName, type Archive, type Me, type PastGame, type Profile, type StatScope } from '../engine/protocol';
import { COLORS } from '../engine/look';
import { countIn, type Stats } from '../engine/results';
import { tryMaps } from './cartes';
import { openFilm } from './game';
import { disablePush } from './push';
import type { Film } from '../engine/film';
import { crest, lookPicker, paint } from './crest';
import { api, deriveKey, flushSolo } from './session';
import { h, icon, modal, plural, s, store, toast } from './ui';

/** Ce que l'accueil prête à ces pages. */
export interface Host { shell(...kids: any[]): void; /** Pleine largeur, avec sa propre classe. */ page(cls: string, ...kids: any[]): void; go(path: string): void; home(): void; me(): Me | null; setMe(m: Me | null): void; setRequests(n: number): void }
const fail = (e: unknown) => toast((e as Error).message);
const MODES: Record<string, string> = MODE_NAMES;
const num = (n: number) => n.toLocaleString('fr-FR');
const nth = (n: number) => (n === 1 ? '1er' : n + 'e');
export const day = (t: number) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
const field = (type: 'text' | 'password', label: string, autocomplete: string, value = '') => {
  const input = h('input', { type, autocomplete, value, required: true, ...(type === 'text' ? { maxlength: 24 } : {}) }) as HTMLInputElement;
  return { input, row: h('label', { class: 'field' }, h('span', { class: 'label' }, label), input) };
};
/** Formulaire dans une fenêtre. `run` rend vrai pour fermer ; le bouton est bloqué pendant l'envoi. */
function ask(title: string, action: string, body: any[], run: () => Promise<void>, extra: any = null): () => void {
  const btn = h('button', { class: 'btn primary' }, action);
  const close = modal(title, h('form', { class: 'stack', onsubmit: async (e: Event) => { e.preventDefault(); if (btn.disabled) return; btn.disabled = true; try { await run(); close(); } catch (x) { fail(x); btn.disabled = false; } } }, body, btn, extra), []);
  document.querySelector<HTMLInputElement>('.veil:last-of-type input')?.focus();
  return close;
}
const strong = (p: string) => { if (p.length < 8) throw new Error('8 caractères au minimum'); return p; };

/** Le code de secours n'est montré qu'ici, une fois. */
function showRecovery(code: string, then: () => void) {
  modal('Ton code de secours', h('div', { class: 'stack' }, h('p', {}, 'Tu es connecté. Garde-le précieusement : c’est le seul moyen de revenir si tu oublies ton mot de passe. Il ne sera plus affiché.'), h('p', { class: 'code selectable' }, code)),
    [{ label: 'Copier', run: () => { navigator.clipboard?.writeText(code).then(() => toast('Code copié'), () => toast('Copie impossible')); showRecovery(code, then); } }, { label: 'C’est noté', primary: true, run: then }]);
}
/** Un invité déjà connu de cet appareil peut verser ses parties dans le compte qu'il ouvre. */
function adoption(host: Host) {
  const me = host.me(); if (!me || me.account) return { row: null, on: () => false };
  const box = h('input', { type: 'checkbox', checked: true }) as HTMLInputElement;
  return { row: h('label', { class: 'check' }, box, h('span', {}, `Y rattacher les parties jouées ici en tant que « ${me.name} »`)), on: () => box.checked };
}
/** Écran classique : se connecter ou créer un compte, avec un identifiant et un mot de passe. */
export function auth(host: Host, then: () => void, tab: 'login' | 'register' = 'login') {
  const me = host.me(), n = field('text', 'Identifiant', 'username', tab === 'register' && me ? me.name : ''), p = field('password', 'Mot de passe', 'current-password'), c = field('password', 'Confirme le mot de passe', 'new-password'), a = adoption(host);
  const error = h('p', { class: 'error', role: 'alert' }), btn = h('button', { class: 'btn primary' }), tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Connexion ou création de compte' });
  const hint = h('p', { class: 'note' }), lost = h('button', { class: 'btn link', type: 'button', onclick: () => { close(); reset(host, then); } }, 'Mot de passe oublié'), adopt = h('div', {}, a.row);
  const pick = lookPicker(me ?? {}, () => n.input.value || 'toi'), looks = h('details', { class: 'advanced' }, h('summary', {}, icon('right', 16), 'Choisir mon blason et ma couleur'), pick.el, h('p', { class: 'note' }, 'Facultatif : tu pourras en changer dans ton profil.')); n.input.addEventListener('input', pick.show);
  const draw = () => {
    const neu = tab === 'register';
    tabs.replaceChildren(...([['login', 'Se connecter'], ['register', 'Créer un compte']] as const).map(([k, l]) => h('button', { type: 'button', class: k === tab ? 'on' : '', 'aria-pressed': String(k === tab), onclick: () => { tab = k; error.textContent = ''; if (k === 'register' && me && !n.input.value) n.input.value = me.name; draw(); n.input.focus(); } }, l)));
    c.row.hidden = looks.hidden = !neu; c.input.required = neu; lost.hidden = neu; adopt.hidden = neu || !a.row; p.input.autocomplete = neu ? 'new-password' : 'current-password';
    hint.textContent = me ? '8 caractères au minimum. Tu gardes les parties jouées ici.' : '8 caractères au minimum. Ton identifiant est aussi ton nom dans le jeu.'; hint.hidden = !neu;
    btn.textContent = neu ? 'Créer mon compte' : 'Se connecter';
  };
  const submit = async (e: Event) => {
    e.preventDefault(); if (btn.disabled) return; error.textContent = ''; btn.disabled = true;
    try {
      const name = n.input.value;
      if (tab === 'register') {
        strong(p.input.value); if (p.input.value !== c.input.value) throw new Error('Les deux mots de passe sont différents.');
        const r = await api<{ me: Me; recovery: string }>('/register', 'POST', { name, key: await deriveKey(name, p.input.value), ...pick.look() });
        host.setMe(r.me); close(); void flushSolo(); showRecovery(r.recovery, then);
      } else {
        host.setMe((await api<{ me: Me }>('/login', 'POST', { name, key: await deriveKey(name, p.input.value), adopt: a.on() })).me); close(); await flushSolo(); then();
      }
    } catch (x) { error.textContent = (x as Error).message; } finally { btn.disabled = false; }
  };
  draw();
  const close = modal('Ton compte', h('form', { class: 'stack', onsubmit: submit }, tabs, n.row, p.row, c.row, hint, looks, adopt, error, btn, lost), []);
  n.input.focus();
}
function reset(host: Host, then: () => void) {
  const n = field('text', 'Identifiant', 'username'), c = field('text', 'Code de secours', 'off'), p = field('password', 'Nouveau mot de passe (8 caractères ou plus)', 'new-password'), a = adoption(host);
  ask('Mot de passe oublié', 'Changer le mot de passe', [n.row, c.row, p.row, a.row], async () => {
    const r = await api<{ me: Me; recovery: string }>('/reset', 'POST', { name: n.input.value, code: c.input.value, key: await deriveKey(n.input.value, strong(p.input.value)), adopt: a.on() });
    host.setMe(r.me); await flushSolo(); showRecovery(r.recovery, then);
  });
}

/** Blason et couleur préférée, à changer quand on veut. Les parties en cours suivent. */
function dressUp(host: Host, then: () => void) {
  const me = host.me()!, pick = lookPicker(me, () => me.name);
  ask('Blason et couleur', 'Enregistrer', [pick.el, h('p', { class: 'note' }, 'Dans une partie, si un autre joueur a déjà ta couleur, il la garde et tu en reçois une bien différente.')], async () => {
    host.setMe((await api<{ me: Me }>('/look', 'PUT', pick.look())).me); toast('Profil enregistré'); then();
  });
}
function rename(host: Host, then: () => void) {
  const me = host.me()!, n = field('text', me.account ? 'Identifiant' : 'Pseudo', 'username', me.name), p = field('password', 'Mot de passe', 'current-password');
  ask(me.account ? 'Changer d’identifiant' : 'Changer de pseudo', 'Enregistrer', [me.account && h('p', {}, 'Tu te connecteras ensuite avec ce nouvel identifiant.'), n.row, me.account && p.row], async () => {
    const name = cleanName(n.input.value); if (name === me.name) return;
    host.setMe((await api<{ me: Me }>('/me', 'PUT', { name, ...(me.account ? { key: await deriveKey(me.name, p.input.value), newKey: await deriveKey(name, p.input.value) } : {}) })).me); then();
  });
}
function password(host: Host) {
  const me = host.me()!, a = field('password', 'Mot de passe actuel', 'current-password'), b = field('password', 'Nouveau mot de passe (8 caractères ou plus)', 'new-password');
  ask('Changer le mot de passe', 'Enregistrer', [h('p', {}, 'Tes autres appareils seront déconnectés.'), h('input', { type: 'text', autocomplete: 'username', value: me.name, hidden: true }), a.row, b.row], async () => {
    await api('/me', 'PUT', { name: me.name, key: await deriveKey(me.name, a.input.value), newKey: await deriveKey(me.name, strong(b.input.value)) }); toast('Mot de passe changé');
  });
}
function recovery(host: Host, then: () => void) {
  const me = host.me()!, p = field('password', 'Mot de passe', 'current-password');
  ask('Nouveau code de secours', 'Créer le code', [h('p', {}, 'L’ancien code, s’il existe, ne marchera plus.'), p.row], async () => { showRecovery((await api<{ recovery: string }>('/recovery', 'POST', { key: await deriveKey(me.name, p.input.value) })).recovery, then); });
}
function logout(host: Host) {
  const me = host.me()!;
  modal('Se déconnecter ?', me.account ? 'Tes parties t’attendent dans ton compte.' : 'Tu joues sans compte : en te déconnectant, tu perds l’accès à tes parties en ligne et à ton historique. Crée d’abord un compte pour les garder.',
    [{ label: me.account ? 'Se déconnecter' : 'Tout perdre et sortir', run: async () => { try { await disablePush().catch(() => {}); await api('/logout', 'POST', {}); host.setMe(null); host.go('/'); host.home(); } catch (e) { fail(e); } } }, { label: 'Rester', primary: true }]);
}

/** Le jeton n'est montré qu'ici, une fois, et n'est gardé nulle part dans le navigateur. */
function showToken(token: string) {
  const copy = h('button', { class: 'btn primary', onclick: () => { void (navigator.clipboard?.writeText(token) ?? Promise.reject()).then(() => toast('Jeton copié'), () => toast('Copie impossible : sélectionne le jeton')); } }, 'Copier');
  modal('Ton jeton Dynamon', h('div', { class: 'stack' }, h('p', {}, 'Copie-le maintenant : il ne sera plus affiché. Il permet seulement de lire le nombre de parties qui t’attendent, jamais de jouer.'), h('p', { class: 'code selectable' }, token),
    h('p', { class: 'note' }, 'Sur ton PC, enregistre-le dans la variable d’environnement DYNAMON_ESUR_TOKEN, puis quitte et relance Dynamon.'), copy), [{ label: 'C’est fait' }]);
}
/** Dynamon, l'îlot de notifications Windows : son jeton de lecture, un seul par compte. */
function dynamon() {
  type State = { active: false } | { active: true; created: number; suffix: string };
  const box = h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Chargement…'));
  const load = async () => {
    try {
      const st = await api<State>('/me/dynamon-token');
      const act = async (run: () => Promise<void>) => { try { await run(); } catch (e) { fail(e); } await load(); };
      const create = () => act(async () => showToken((await api<{ token: string }>('/me/dynamon-token', 'POST', {})).token));
      box.replaceChildren(...(st.active ? [h('p', {}, `Jeton actif, créé le ${day(st.created)}, finissant par `, h('b', {}, st.suffix), '.'),
        h('button', { class: 'btn', onclick: () => modal('Renouveler le jeton ?', 'Le jeton actuel cessera de marcher tout de suite. Il faudra donner le nouveau à Dynamon.', [{ label: 'Renouveler', run: create }, { label: 'Annuler', primary: true }]) }, 'Renouveler le jeton'),
        h('button', { class: 'btn danger', onclick: () => modal('Révoquer le jeton ?', 'Dynamon ne pourra plus lire tes parties en attente.', [{ label: 'Révoquer', run: () => act(async () => { await api('/me/dynamon-token', 'DELETE'); toast('Jeton révoqué'); }) }, { label: 'Annuler', primary: true }]) }, 'Révoquer le jeton')]
        : [h('button', { class: 'btn', onclick: create }, 'Créer un jeton')]));
    } catch (e) { box.replaceChildren(h('p', {}, (e as Error).message), h('button', { class: 'btn', onclick: load }, 'Réessayer')); }
  };
  void load();
  return h('section', { class: 'form', id: 'integrations' }, h('h2', {}, 'Intégrations'), h('strong', {}, 'Dynamon'), h('p', { class: 'note' }, 'L’îlot de notifications pour Windows : il affiche le nombre de parties où c’est à toi de jouer.'), box);
}

export const top = (title: string, back: () => void) => h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: back }, icon('back')), h('h1', { class: 'sub grow' }, title));
const tile = (value: string, label: string) => h('div', { class: 'tile' }, h('strong', {}, value), h('span', {}, label));
const pct = (w: number, g: number) => (g ? Math.round((100 * w) / g) + ' %' : '–');

export function statsBlock(st: Stats, none = 'Aucune partie terminée ici pour l’instant. Tes chiffres apparaîtront à la fin de la première.', extra: [string, [string, { games: number; wins: number }][]][] = []) {
  if (!st.games) return h('p', { class: 'note' }, none);
  const table = (head: string, rows: [string, { games: number; wins: number }][]) => rows.length > 0 && h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, [head, 'Parties', 'Victoires'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, rows.map(([k, v]) => h('tr', {}, h('th', { scope: 'row' }, k), h('td', {}, num(v.games)), h('td', {}, `${num(v.wins)} (${pct(v.wins, v.games)})`)))));
  return h('div', { class: 'stack' },
    h('div', { class: 'tiles' }, tile(num(st.games), st.games > 1 ? 'parties' : 'partie'), tile(num(st.wins), st.wins > 1 ? 'victoires' : 'victoire'), tile(pct(st.wins, st.games), 'de victoires'),
      tile(num(st.streak), 'série en cours'), tile(num(st.best), 'meilleure série'), tile(st.avgRank === null ? '–' : st.avgRank.toLocaleString('fr-FR', { maximumFractionDigits: 1 }), 'place moyenne'),
      tile(num(st.conquests), 'territoires conquis'), tile(num(st.destroyed), 'armées détruites'), tile(num(st.lost), 'armées perdues'),
      tile(num(st.chests), 'coffres gagnés'), tile(st.fastest === null ? '–' : plural(st.fastest, 'tour'), 'victoire la plus rapide'), tile(num(st.quits), st.quits > 1 ? 'abandons' : 'abandon')),
    table('Mode', Object.entries(st.modes).map(([k, v]) => [MODES[k] ?? k, v])), table('Joueurs', Object.entries(st.sizes).map(([k, v]) => [`À ${k}`, v])), extra.map(([head, rows]) => table(head, rows)));
}
export const outcome = (g: Pick<PastGame, 'quit' | 'won' | 'rank' | 'seats'>) => (g.quit ? 'Abandon' : g.won ? 'Victoire' : `${nth(g.rank)} sur ${g.seats.length}`);

export async function profile(host: Host, scope: StatScope = store.get<StatScope>('scope', 'tous'), at?: 'stats') {
  const me = host.me(); if (!me) return host.home();
  const back = () => { host.go('/'); host.home(); }, again = () => profile(host, scope), root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…'));
  host.shell(top('Profil', back), root);
  await flushSolo();
  let p: Profile; try { p = await api<Profile>('/profile'); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message), h('button', { class: 'btn', onclick: again }, 'Réessayer')); return; }
  if (!root.isConnected) return;
  const stats = h('div'), list = h('div', { class: 'games' }), more = h('button', { class: 'btn', hidden: true }, 'Parties plus anciennes');
  let page = 0;
  const load = async (before = '') => {
    const mine = ++page; more.disabled = true;
    try {
      const r = await api<{ games: PastGame[]; next: string | null }>(`/history?scope=${scope}&before=${before}`); if (mine !== page) return;
      if (!before) list.replaceChildren(...(r.games.length ? [] : [h('p', { class: 'note' }, 'Aucune partie terminée.')]));
      for (const g of r.games) list.append(h('button', { class: 'gamerow past' + (g.won ? ' won' : ''), onclick: () => { host.go('/profil/partie/' + g.id); past(host, g.id); } }, h('i', { class: 'th ' + g.theme }),
        h('span', { class: 'grow' }, h('strong', {}, outcome(g)), h('small', {}, 'Contre ' + g.seats.filter((x) => !x.me).map((x) => x.name).join(', ')), h('small', {}, `${day(g.ended)} · ${plural(g.turns, 'tour')} · ${MODES[g.mode] ?? g.mode}`)), icon('next', 16)));
      more.hidden = !r.next; more.onclick = () => load(r.next!);
    } catch (e) { if (mine === page) { fail(e); if (before) more.hidden = false; } } finally { more.disabled = false; }
  };
  const tabs = h('div', { class: 'seg', role: 'group', 'aria-label': 'Parties prises en compte' });
  const draw = () => {
    tabs.replaceChildren(...([['tous', 'Toutes'], ['amis', 'Entre amis'], ['ia', 'Contre l’IA']] as [StatScope, string][]).map(([k, l]) => h('button', { type: 'button', class: k === scope ? 'on' : '', 'aria-pressed': String(k === scope), onclick: () => { scope = k; store.set('scope', k); draw(); } }, l)));
    stats.replaceChildren(statsBlock(p.stats[scope])); return load();
  };
  root.replaceChildren(
    h('section', { class: 'form idcard' }, crest(p.me, 84, true), h('div', { class: 'grow' }, h('strong', {}, p.me.name), h('small', {}, p.me.color ? 'Couleur préférée : ' + COLORS[p.me.color].name.toLowerCase() : 'Aucune couleur préférée'), h('small', {}, `${p.me.account ? 'Compte' : 'Invité'} depuis le ${day(p.since)}`)),
      h('div', { class: 'row wrap' }, h('button', { class: 'btn' + (p.me.account ? ' primary' : ''), onclick: () => dressUp(host, again) }, 'Changer mon blason et ma couleur'), h('button', { class: 'btn', onclick: () => document.getElementById('compte')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }, 'Mon compte'))),
    ...(p.me.account ? [] : [h('div', { class: 'form' }, h('p', {}, 'Tu joues sans compte : tes parties et tes statistiques ne sont accessibles que depuis ce navigateur.'), h('button', { class: 'btn primary', onclick: () => auth(host, again, 'register') }, 'Créer un compte'), h('button', { class: 'btn', onclick: () => auth(host, again) }, 'J’ai déjà un compte'))]),
    tabs, h('section', { class: 'form', id: 'stats' }, h('h2', {}, 'Statistiques'), stats),
    ...(p.rivals.length ? [h('section', { class: 'form' }, h('h2', {}, 'Face à face'), h('p', { class: 'note' }, 'Qui a fini devant l’autre dans vos parties communes.'), h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Joueur', 'Parties', 'Devant', 'Derrière'].map((x) => h('th', { scope: 'col' }, x)))), h('tbody', {}, p.rivals.map((r) => h('tr', {}, h('th', { scope: 'row' }, h('span', { class: 'withcrest' }, crest(r, 26, true), r.name)), h('td', {}, num(r.games)), h('td', {}, num(r.wins)), h('td', {}, num(r.losses)))))))] : []),
    h('h2', {}, 'Historique'), list, more,
    ...(p.me.account ? [dynamon()] : []),
    h('section', { class: 'form', id: 'compte' }, h('h2', {}, 'Compte'), h('p', { class: 'note' }, p.me.account && !p.recovery ? 'Tu n’as pas encore de code de secours : crée-en un, c’est le seul recours si tu oublies ton mot de passe.' : p.me.account ? 'Tu te connectes avec ton identifiant et ton mot de passe.' : 'Tu joues en invité, sur ce navigateur seulement.'),
      h('button', { class: 'btn', onclick: () => rename(host, again) }, p.me.account ? 'Changer d’identifiant' : 'Changer de pseudo'),
      p.me.account && h('button', { class: 'btn', onclick: () => password(host) }, 'Changer le mot de passe'),
      p.me.account && h('button', { class: 'btn' + (p.recovery ? '' : ' primary'), onclick: () => recovery(host, again) }, 'Nouveau code de secours'),
      p.me.account && h('button', { class: 'btn', onclick: async () => { try { const { count } = await api<{ count: number }>('/logout-others', 'POST', {}); toast(count ? `${plural(count, 'appareil déconnecté', 'appareils déconnectés')}` : 'Aucun autre appareil connecté'); } catch (e) { fail(e); } } }, 'Déconnecter mes autres appareils'),
      h('button', { class: 'btn danger', onclick: () => logout(host) }, 'Se déconnecter')));
  void draw().then(() => { if (at) tabs.scrollIntoView({ block: 'start' }); });
}

/** Une partie de l'historique : classement, courbe des territoires et carte tour par tour. */
export async function past(host: Host, id: number) {
  const back = () => { host.go('/profil'); profile(host); }, root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…'));
  host.shell(top('Partie terminée', back), root);
  let game: PastGame, archive: Archive | null, replay: boolean;
  try { ({ game, archive, replay } = await api<{ game: PastGame; archive: Archive | null; replay: boolean }>('/history/' + id)); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message)); return; }
  if (archive) await tryMaps([archive.map]);
  paint(game.seats); const order = game.seats.map((x, i) => ({ ...x, i })).sort((a, b) => a.rank - b.rank), winner = order[0], tally = archive?.tally;
  const why = game.by === 'collines' ? 'en tenant les trois collines' : game.by === 'mission' ? 'en remplissant sa mission secrète' : game.by === 'elimination' ? 'en éliminant tout le monde' : game.by === 'abandon' ? 'par abandon de son dernier adversaire' : '';
  root.replaceChildren(
    h('section', { class: 'form' }, h('div', {}, h('strong', { class: 'big' }, outcome(game)), h('p', { class: 'note' }, `${winner.me && !game.quit ? 'Tu l’emportes' : winner.rank === 1 && game.by ? `${winner.name}${winner.quit ? ' (repris par l’IA)' : ''} l’emporte` : 'Partie arrêtée'}${game.by && why ? ' ' + why : ''}. ${MODES[game.mode] ?? game.mode}, ${plural(game.turns, 'tour')}, ${day(game.ended)}.`)),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl board' }, h('thead', {}, h('tr', {}, ['Joueur', ...(tally ? ['Prises', 'Tuées', 'Pertes', 'Coffres'] : [])].map((x) => h('th', { scope: 'col' }, x)))),
        h('tbody', {}, order.map((x) => h('tr', { class: 'p' + x.i }, h('th', { scope: 'row' }, h('span', { class: 'who' }, crest(x, 26), `${x.rank}. ${x.me ? 'Toi' : x.name}`), (x.quit || x.bot) && h('small', {}, x.quit ? 'a abandonné' : 'IA')), tally && [tally[x.i].conquests, tally[x.i].destroyed, tally[x.i].lost, tally[x.i].chests].map((v) => h('td', {}, num(v)))))))), tally && h('p', { class: 'note' }, 'Prises : territoires conquis. Tuées et pertes : armées.')),
    ...(replay ? [h('button', { class: 'btn primary big', onclick: () => openFilm(() => api<Film>(`/games/${game.code}/replay`)) }, icon('play', 18), 'Revoir la partie')] : []),
    ...(archive ? [film(game, archive)] : []));
}

function film(game: PastGame, a: Archive) {
  const n = a.frames.length, map = MAPS[a.map], fits = !!map && map.territories.length === a.frames[0].length;
  const counts = game.seats.map((_, p) => a.frames.map((f) => countIn(f, p))), max = Math.max(1, ...counts.flat());
  // Repères : le cliché k montre la carte avant le tour from + k ; le dernier est la fin de la partie.
  const W = 420, H = 150, L = 30, R = 8, T = 8, B = 8, X = (k: number) => (n < 2 ? (L + W - R) / 2 : L + (k * (W - L - R)) / (n - 1)), Y = (v: number) => H - B - (v * (H - T - B)) / max;
  const cursor = s('line', { class: 'cursor', y1: T, y2: H - B }), dots = game.seats.map((_, p) => s('circle', { r: 4.5, class: 'cdot p' + p }));
  const mid = Math.round(max / 2), ticks = [...new Set([0, mid, max])];
  const chart = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'curve', role: 'img', 'aria-label': 'Territoires tenus par chaque joueur, tour par tour' },
    ...ticks.map((v) => s('line', { class: 'grid', x1: L, x2: W - R, y1: Y(v), y2: Y(v) })), ...ticks.map((v) => s('text', { class: 'tick', x: L - 6, y: Y(v) + 4 }, String(v))),
    cursor, ...counts.map((c, p) => s('path', { class: 'series p' + p, d: c.map((v, k) => `${k ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(v).toFixed(1)}`).join('') })), ...dots);
  const lands = fits ? map.territories.map((t) => s('path', { d: t.d })) : [], [x0, y0, x1, y1] = fits ? map.bbox : [0, 0, 1, 1];
  const label = h('strong', {}), values = game.seats.map(() => h('b', {}));
  const slider = h('input', { type: 'range', min: 0, max: n - 1, step: 1, 'aria-label': 'Tour affiché' }) as HTMLInputElement;
  const show = (k: number) => {
    slider.value = String(k); const name = k === n - 1 ? 'Fin de la partie' : `Début du tour ${a.from + k}`; label.textContent = name; slider.setAttribute('aria-valuetext', name);
    cursor.setAttribute('x1', String(X(k))); cursor.setAttribute('x2', String(X(k)));
    dots.forEach((d, p) => { d.setAttribute('cx', String(X(k))); d.setAttribute('cy', String(Y(counts[p][k]))); }); values.forEach((v, p) => { v.textContent = String(counts[p][k]); });
    lands.forEach((el, t) => { const c = a.frames[k][t]; el.setAttribute('class', c === '.' ? 'neutral' : 'p' + c); });
  };
  let timer = 0;
  const stop = () => { clearInterval(timer); timer = 0; playBtn.replaceChildren(icon('play')); playBtn.setAttribute('aria-label', 'Rejouer la partie'); };
  const playBtn = h('button', { class: 'ib', onclick: () => {
    if (timer) return stop(); if (+slider.value >= n - 1) show(0);
    playBtn.replaceChildren(icon('pause')); playBtn.setAttribute('aria-label', 'Pause');
    timer = window.setInterval(() => { if (!playBtn.isConnected || +slider.value >= n - 1) return stop(); show(+slider.value + 1); }, 700);
  } });
  stop(); slider.addEventListener('input', () => { stop(); show(+slider.value); });
  const pick = (e: PointerEvent) => { const b = chart.getBoundingClientRect(), x = ((e.clientX - b.left) / b.width) * W; stop(); show(Math.max(0, Math.min(n - 1, Math.round(((x - L) / (W - L - R)) * (n - 1))))); };
  chart.addEventListener('pointermove', (e) => pick(e as PointerEvent)); chart.addEventListener('pointerdown', (e) => pick(e as PointerEvent));
  const box = h('section', { class: 'form film' }, h('h2', {}, 'Le film de la partie'),
    fits ? s('svg', { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, class: 'mini', role: 'img', 'aria-label': 'Carte au tour choisi' }, ...lands, s('path', { class: 'region', d: map.regions.map((r) => r.d).join('') })) : h('p', { class: 'note' }, 'La carte a changé depuis cette partie : seule la courbe reste disponible.'),
    n > 1 && h('div', { class: 'line' }, playBtn, slider), label,
    h('div', { class: 'keys' }, game.seats.map((x, p) => h('span', { class: 'p' + p }, h('i', { class: 'dot' }), x.me ? 'Toi' : x.name, ' ', values[p]))),
    n > 1 && h('span', { class: 'label' }, 'Territoires tenus, tour par tour'), n > 1 && chart);
  show(n - 1); return box;
}
