import '@fontsource/grenze-gotisch/latin-500.css';
import '@fontsource/grenze-gotisch/latin-600.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-500.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-700.css';
import './style.css';
import { FACTIONS, MAPS, type FactionId } from '../engine/engine';
import { TURN_HOURS, type Me, type NewGame, type Packet, type Theme } from '../engine/protocol';
import { GameScreen, rules, shareGame } from './game';
import { LocalSession, OnlineSession, api, deriveKey, localGames, myGames, serverUp, type Session } from './session';
import { h, icon, modal, s, store, toast } from './ui';
import { disablePush, enablePush, pushState } from './push';

let up = false, me: Me | null = null, screen: GameScreen | null = null, lobby: OnlineSession | null = null;
const theme = () => store.get<Theme>('theme', 'fantastique');
const setTheme = (t: Theme) => { store.set('theme', t); document.documentElement.dataset.theme = t; };
const go = (path: string) => { if (up) history.pushState(null, '', path); };

function shell(...kids: any[]) {
  const m = MAPS.bretagne, [x0, y0, x1, y1] = m.bbox;
  document.documentElement.dataset.theme = theme();
  document.body.replaceChildren(h('main', { class: 'home' }, h('div', { class: 'backdrop', 'aria-hidden': 'true' }, s('svg', { viewBox: `${x0} ${y0} ${x1 - x0} ${y1 - y0}`, preserveAspectRatio: 'xMidYMid slice' }, s('path', { d: m.territories.map((t) => t.d).join(''), class: 'bd-land' }), s('path', { d: m.borders.region, class: 'bd-line' }))), h('div', { class: 'column' }, kids)));
}
const fail = (e: unknown) => toast((e as Error).message);
const seg = <T extends string | number>(label: string, opts: [T, string][], val: T, set: (v: T) => void) => {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = () => box.replaceChildren(...opts.map(([v, l]) => h('button', { type: 'button', class: v === val ? 'on' : '', 'aria-pressed': String(v === val), onclick: () => { val = v; set(v); draw(); } }, l)));
  draw(); return h('div', { class: 'field' }, h('span', { class: 'label' }, label), box);
};

function play(ses: Session) { lobby = null; screen = new GameScreen(ses, () => { screen = null; go('/'); home(); }); }

async function home() {
  lobby?.close(); lobby = null;
  const solo = localGames(), list = h('div', { class: 'games' });
  const row = (title: string, sub: string, act: boolean, run: () => void, t: Theme) => h('button', { class: 'gamerow' + (act ? ' act' : ''), onclick: run }, h('i', { class: 'th ' + t }), h('span', { class: 'grow' }, h('strong', {}, title), h('small', {}, sub)), act && h('em', {}, 'À toi'), icon('next', 16));
  shell(h('header', { class: 'logo' }, h('h1', {}, 'ESUR'), h('p', {}, 'Ordres secrets, résolution simultanée. Trois collines à tenir.')),
    h('div', { class: 'stack' }, h('button', { class: 'btn primary big', onclick: () => create(!up) }, up ? 'Nouvelle partie' : 'Jouer contre l’IA'),
      up && h('button', { class: 'btn big', onclick: () => create(true) }, icon('bot'), 'Jouer en solo contre l’IA'), up && h('button', { class: 'btn big', onclick: join }, 'Rejoindre avec un code')),
    list, h('div', { class: 'row wrap foot' }, seg<Theme>('Univers', [['fantastique', 'Fantastique'], ['spatial', 'Spatial']], theme(), setTheme)),
    h('div', { class: 'row wrap foot' }, h('button', { class: 'btn', onclick: () => rules() }, icon('log'), 'Règles'), up && h('button', { class: 'btn', onclick: account }, icon('user'), me ? me.name : 'Compte'), up && me && h('button', { class: 'btn', onclick: notif }, icon('bell'), 'Notifications')));
  for (const g of solo) list.append(row('Solo contre ' + g.names.slice(1).join(', '), g.state.winner !== null ? 'Terminée' : `Tour ${g.state.turn}`, false, () => { const l = LocalSession.open(g.id); if (l) play(l); }, g.theme));
  if (up && me) try { for (const g of (await myGames()).reverse()) list.prepend(row(g.names.join(', '), `${g.code} · ${g.status === 'lobby' ? 'en attente de joueurs' : g.status === 'over' ? 'terminée' : 'tour ' + g.turn}`, g.myTurn, () => openGame(g.code), g.theme)); } catch (e) { fail(e); }
  if (list.childElementCount) list.prepend(h('h2', {}, 'Tes parties'));
}

/** Demande un pseudo si besoin. Aucun mot de passe n'est exigé pour jouer. */
function identify(then: () => void) {
  if (me) return then();
  const inp = h('input', { type: 'text', maxlength: 20, autocomplete: 'nickname', 'aria-label': 'Ton pseudo', placeholder: 'Ton pseudo' }) as HTMLInputElement;
  const run = async () => { try { me = (await api<{ me: Me }>('/guest', 'POST', { name: inp.value })).me; close(); then(); } catch (e) { fail(e); } };
  const close = modal('Comment t’appelles-tu ?', h('form', { class: 'stack', onsubmit: (e: Event) => { e.preventDefault(); run(); } }, inp, h('button', { class: 'btn primary' }, 'Continuer'), h('button', { class: 'btn link', type: 'button', onclick: () => { close(); login(then); } }, 'J’ai déjà un compte')), []);
  inp.focus();
}

function create(solo: boolean) {
  const n: NewGame = { mode: 'collines', fog: 'normal', theme: theme(), players: 4, bots: 0, turnHours: 72, factions: false, faction: 'voile' };
  const fac = h('div', { class: 'field', hidden: true });
  const facs = Object.entries(FACTIONS).filter(([k]) => k !== 'aucun') as [FactionId, (typeof FACTIONS)[FactionId]][];
  const drawFac = () => { fac.hidden = !n.factions; fac.replaceChildren(h('span', { class: 'label' }, 'Ton peuple'), ...facs.map(([k, f]) => h('button', { class: 'pick' + (n.faction === k ? ' on' : ''), 'aria-pressed': String(n.faction === k), onclick: () => { n.faction = k; drawFac(); } }, h('strong', {}, f.name), h('small', {}, f.desc)))); };
  const bots = h('div'), drawBots = () => { n.bots = Math.min(n.bots, n.players - 1); bots.replaceChildren(solo ? '' : seg<number>('Dont IA', Array.from({ length: n.players }, (_, i) => [i, String(i)] as [number, string]), n.bots, (v) => { n.bots = v; })); };
  drawBots(); drawFac();
  const run = async () => {
    if (solo) { const s = LocalSession.create(n, me?.name ?? 'Toi'); return play(s); }
    identify(async () => { try { const p = await api<Packet>('/games', 'POST', n); openGame(p.code); } catch (e) { fail(e); } });
  };
  shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: home }, icon('back')), h('h1', { class: 'sub' }, solo ? 'Partie solo' : 'Nouvelle partie')),
    h('div', { class: 'form' }, seg<NewGame['mode']>('Mode', [['collines', 'Trois collines'], ['conquete', 'Conquête']], n.mode, (v) => { n.mode = v; }), seg<number>('Joueurs', [2, 3, 4, 5].map((x) => [x, String(x)]), n.players, (v) => { n.players = v; drawBots(); }), bots,
      seg<NewGame['fog']>('Brouillard de guerre', [['normal', 'Normal'], ['leger', 'Léger'], ['aucun', 'Aucun']], n.fog, (v) => { n.fog = v; }),
      !solo && seg<number>('Temps par tour', [...TURN_HOURS.map((x) => [x, x / 24 + ' j'] as [number, string]), [0, 'Sans limite']], 72, (v) => { n.turnHours = v || null; }),
      seg<Theme>('Univers', [['fantastique', 'Fantastique'], ['spatial', 'Spatial']], n.theme, (v) => { n.theme = v; setTheme(v); }),
      solo && seg<string>('Peuples (à l’essai)', [['non', 'Non'], ['oui', 'Oui']], 'non', (v) => { n.factions = v === 'oui'; drawFac(); }), fac,
      h('button', { class: 'btn primary big', onclick: run }, solo ? 'Commencer' : 'Créer la partie')));
}

function join() {
  const inp = h('input', { type: 'text', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Code de la partie', placeholder: 'Code' }) as HTMLInputElement;
  const close = modal('Rejoindre une partie', h('form', { class: 'stack', onsubmit: (e: Event) => { e.preventDefault(); close(); openGame(inp.value.trim().toUpperCase()); } }, inp, h('button', { class: 'btn primary' }, 'Rejoindre')), []);
  inp.focus();
}
function openGame(code: string) {
  identify(async () => {
    try { await api('/games/' + code + '/join', 'POST', {}); const ses = await OnlineSession.open(code); go('/g/' + code); if (ses.packet.status === 'lobby') showLobby(ses); else play(ses); }
    catch (e) { fail(e); go('/'); home(); }
  });
}
function showLobby(ses: OnlineSession) {
  lobby = ses;
  const draw = () => {
    const p = ses.packet; if (p.status !== 'lobby') return play(ses);
    setTheme(p.theme); const missing = p.seats.filter((x) => x.empty).length, facs = Object.entries(FACTIONS).filter(([k]) => k !== 'aucun');
    shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: () => { go('/'); home(); } }, icon('back')), h('h1', { class: 'sub' }, 'Partie ' + p.code)),
      h('div', { class: 'form' }, h('ol', { class: 'lobby' }, p.seats.map((x, i) => h('li', { class: 'p' + i }, h('i', {}), h('span', { class: 'grow' }, x.empty ? 'Place libre' : x.name), x.faction !== 'aucun' && h('small', {}, FACTIONS[x.faction].name), x.bot && icon('bot', 18)))),
        p.settings.factions && h('div', { class: 'field' }, h('span', { class: 'label' }, 'Ton peuple'), facs.map(([k, f]) => h('button', { class: 'pick' + (p.seats[p.me].faction === k ? ' on' : ''), onclick: async () => { try { ses.packet = await api('/games/' + p.code + '/faction', 'POST', { faction: k }); draw(); } catch (e) { fail(e); } } }, h('strong', {}, f.name), h('small', {}, f.desc)))),
        h('button', { class: 'btn big' + (missing ? ' primary' : ''), onclick: () => shareGame(p.code) }, icon('share'), 'Inviter tes amis'),
        p.host ? h('button', { class: 'btn big' + (missing ? '' : ' primary'), onclick: () => ses.start().catch(fail) }, missing ? `Commencer avec ${missing} IA à la place` : 'Commencer') : h('p', { class: 'note' }, 'La partie démarre quand son créateur la lance.')));
  };
  ses.onChange = draw; draw();
}

function login(then: () => void) {
  const n = h('input', { type: 'text', maxlength: 20, autocomplete: 'username', placeholder: 'Pseudo', 'aria-label': 'Pseudo' }) as HTMLInputElement, p = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' }) as HTMLInputElement;
  const close = modal('Se connecter', h('form', { class: 'stack', onsubmit: async (e: Event) => { e.preventDefault(); try { me = (await api<{ me: Me }>('/login', 'POST', { name: n.value, key: await deriveKey(n.value, p.value) })).me; close(); then(); } catch (x) { fail(x); } } }, n, p, h('button', { class: 'btn primary' }, 'Se connecter')), []);
  n.focus();
}
function account() {
  if (!me) return identify(home);
  if (me.account) return void modal(me.name, h('p', {}, 'Tu peux retrouver tes parties sur n’importe quel appareil avec ton pseudo et ton mot de passe.'), [{ label: 'Se déconnecter', run: async () => { try { await disablePush(); await api('/logout', 'POST', {}); me = null; home(); } catch (e) { fail(e); } } }, { label: 'Fermer', primary: true }]);
  const p = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, required: true, placeholder: 'Mot de passe (8 caractères ou plus)', 'aria-label': 'Mot de passe' }) as HTMLInputElement;
  const close = modal('Créer un compte', h('form', { class: 'stack', onsubmit: async (e: Event) => { e.preventDefault(); if (p.value.length < 8) return toast('8 caractères au minimum'); try { me = (await api<{ me: Me }>('/register', 'POST', { key: await deriveKey(me!.name, p.value) })).me; close(); toast('Compte créé'); home(); } catch (x) { fail(x); } } }, h('p', {}, `Ajoute un mot de passe à « ${me.name} » pour retrouver tes parties sur un autre appareil. Il n’y a pas de récupération par e-mail : note-le.`), h('input', { type: 'text', autocomplete: 'username', value: me.name, hidden: true }), p, h('button', { class: 'btn primary' }, 'Créer le compte')), []);
  p.focus();
}
async function notif() {
  const st = await pushState();
  if (st === 'impossible') return void modal('Notifications', h('p', {}, /iPhone|iPad/.test(navigator.userAgent) ? 'Sur iPhone, ajoute d’abord ESUR à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »), ouvre-le depuis cette icône et reviens ici.' : 'Ce navigateur ne prend pas en charge les notifications.'));
  if (st === 'active') return void modal('Notifications', 'Tu es prévenu sur cet appareil à chaque nouveau tour.', [{ label: 'Désactiver', run: () => disablePush().then(() => toast('Notifications coupées'), fail) }, { label: 'Fermer', primary: true }]);
  try { await enablePush(); toast('Tu seras prévenu à chaque nouveau tour'); } catch (e) { fail(e); }
}

function route() {
  screen?.destroy(); screen = null; lobby?.close(); lobby = null;
  const m = location.pathname.match(/^\/g\/([A-Z0-9]{4,6})$/i);
  if (up && m) openGame(m[1].toUpperCase()); else home();
}
(async () => {
  setTheme(theme()); ({ up, me } = await serverUp());
  if (up && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (up) addEventListener('popstate', route);
  route();
})();
