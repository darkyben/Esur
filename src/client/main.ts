import logo720 from './fantasy/logo-720.webp';
import logo1200 from './fantasy/logo-1200.webp';
import cadre from './fantasy/cadre.webp';
import '@fontsource/aleo/latin-700.css';
import '@fontsource/barlow-semi-condensed/latin-500.css';
import '@fontsource/barlow-semi-condensed/latin-700.css';
import '@fontsource/chakra-petch/latin-500.css';
import '@fontsource/chakra-petch/latin-700.css';
import './style.css';
import './carte.css';
import './fantasy.css';
import './explorer.css';
import './accueil.css';
import './attendu.css';
import { gamesPanel, noGames } from './accueil';
import { modeArt } from './art';
import { forgetWaiting, setWaiting, startWaiting, waitingBtn } from './attendu';
import { drawShape, mapName, shapeOf, warmMaps } from './cartes';
import { crest, crestSrc, paint } from './crest';
import { cleanLook } from '../engine/look';
import { CREEP_ARMIES, DEFAULTS, isMap } from '../engine/engine';
import { MAX_SEATS, MODE_NAMES, TURN_HOURS, type GameSummary, type Me, type NewGame, type Packet, type Theme } from '../engine/protocol';
import { EXPLORER_ART, chestsPage, explorerButtons, folksPage, mapsPage, OSM, osmCredit } from './explorer';
import { clanInvite, clanPage, clanRow, clansPage, getClans, joinClan, openClans, openClanStats, picker } from './clans';
import { acceptLink, friendsPage } from './friends';
import { GameScreen, rules, shareGame } from './game';
import { auth, past, profile, type Host } from './profile';
import { mapPicker } from './rematch';
import { playerPage } from './player';
import { rankingPage } from './ranking';
import { LocalSession, OnlineSession, api, flushSolo, localGames, myGames, serverUp, type Session } from './session';
import { atMost, ready } from './tot';
import { glyph, h, icon, modal, plural, s, store, toast } from './ui';
import { renew, stayFresh } from './update';
import { disablePush, enablePush, pushState } from './push';

let up = false, requests = 0, me: Me | null = null, screen: GameScreen | null = null, lobby: OnlineSession | null = null;
/** Le choix de l'univers est masqué : on reste en fantasy. Le thème spatial sert encore aux parties déjà lancées avec lui. */
const theme = (): Theme => 'fantastique';
const setTheme = (t: Theme) => { document.documentElement.dataset.theme = t; };
/** Le joueur de cet appareil. Son apparence est gardée ici pour les parties solo, même sans réseau. */
const meet = (m: Me | null) => { if (m?.name !== me?.name) forgetWaiting(); me = m; store.set('look', m && cleanLook(m)); };
const go = (path: string) => { if (up) history.pushState(null, '', path); };

/** Barre de menu, en haut de toutes les pages hors partie. */
function topbar() {
  const item = (label: string, ic: string, gl: string, run: () => void, full = label, on = false, short = label) => h('button', { class: 'nav', 'aria-label': full, title: full, 'aria-current': on && 'page', onclick: run }, glyph(gl, ic, 22), h('span', { class: 'long' }, label), h('span', { class: 'court' }, short));
  return h('header', { class: 'topbar' }, h('button', { class: 'brand', 'aria-label': 'LASTOMBÉ, accueil', onclick: () => { go('/'); home(); } }, 'LASTOMBÉ'),
    h('nav', { 'aria-label': 'Menu' }, item('Règles', 'log', 'rouleau', () => rules()), up && me && [h('div', { class: 'navbox' }, item('Amis', 'user', 'drapeau', openFriends, requests ? `Amis, ${plural(requests, 'demande')} en attente` : 'Amis', location.pathname === '/amis'), requests > 0 && h('b', { class: 'dotnum', 'aria-hidden': 'true' }, requests)), h('div', { class: 'navbox pc' }, item('Clans', 'zones', 'ecu', () => openClans(host), 'Clans', location.pathname.startsWith('/clan'))), item('Classement', 'couronne', 'couronne', openRanking, 'Classement', /^\/(classement|joueur\/.*)$/.test(location.pathname)), item('Statistiques', 'list', 'epees', () => openProfile('stats'), 'Statistiques et historique', location.pathname.startsWith('/profil'), 'Stats'), item('Notifications', 'bell', 'cloche', notif, 'Notifications', false, 'Notifs')]),
    waitingBtn(), up && (me ? h('button', { class: 'btn small player', title: 'Mon profil', onclick: () => openProfile() }, crest(me, 26, true, true), h('span', {}, me.name))
      : h('div', { class: 'enter' }, h('button', { class: 'btn small', onclick: () => auth(host, home) }, 'Se connecter'), h('button', { class: 'btn small primary', onclick: () => auth(host, home, 'register') }, 'Créer un compte'))));
}
function shell(...kids: any[]) {
  paint();
  document.documentElement.dataset.theme = theme();
  document.body.replaceChildren(topbar(), h('main', { class: 'home' }, h('div', { class: 'backdrop', 'aria-hidden': 'true' }, drawShape(shapeOf('bretagne2')!, undefined, { preserveAspectRatio: 'xMidYMid slice' })), h('div', { class: 'column' }, kids)));
}
/** Page qui occupe toute la largeur, sous la barre de menu. */
function page(cls: string, ...kids: any[]) { paint(); document.documentElement.dataset.theme = theme(); document.body.replaceChildren(topbar(), h('main', { class: cls }, kids)); }
const fail = (e: unknown) => toast((e as Error).message);
const seg = <T extends string | number>(label: string, opts: [T, string][], val: T, set: (v: T) => void) => {
  const box = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = () => box.replaceChildren(...opts.map(([v, l]) => h('button', { type: 'button', class: v === val ? 'on' : '', 'aria-pressed': String(v === val), onclick: () => { val = v; set(v); draw(); } }, l)));
  draw(); return h('div', { class: 'field' }, h('span', { class: 'label' }, label), box);
};

const host: Host = { shell, page, go, home: () => void home(), me: () => me, setMe: (m) => { meet(m); if (!m) requests = 0; }, setRequests: (n) => { if (n === requests) return; requests = n; document.querySelector('.topbar')?.replaceWith(topbar()); } };
const openRanking = () => { go('/classement'); rankingPage(host); };
const openFriends = () => { go('/amis'); friendsPage(host); };
/** Ces pages se lisent sans compte et sans serveur. */
const showMaps = (id?: string) => { lobby?.close(); lobby = null; mapsPage(host, id, (m) => { store.set('map', m); go('/'); create(!up); }); };
const showFolks = () => { lobby?.close(); lobby = null; folksPage(host, () => { go('/'); create(!up, true); }); };
const showChests = () => { lobby?.close(); lobby = null; chestsPage(host, () => { go('/'); create(!up); }); };
const openProfile = (at?: 'stats') => { go('/profil'); profile(host, undefined, at); };

function play(ses: Session) { lobby = null; screen = new GameScreen(ses, () => { screen = null; go('/'); home(); }, (to) => { screen = null; if (typeof to === 'string') openGame(to); else play(to); });
  const at = resume, now = screen; resume = null;
  if (at?.code === ses.packet.code) requestAnimationFrame(() => requestAnimationFrame(() => { if (screen === now) now.view.place(at.spot); })); // après le cadrage d'ouverture
}

/** Ouvre une partie solo dès que sa carte est là, sauf si le joueur est parti ailleurs entre-temps. */
async function begin(p: Promise<LocalSession | null>) {
  const page = document.querySelector('main');
  try { const ses = await p; if (ses && !screen && page?.isConnected) play(ses); } catch (e) { fail(e); }
}

const atHome = () => location.pathname === '/' && !screen && !!document.querySelector('.logo') && !document.querySelector('.veil');
/** Une fonction sans argument : elle sert telle quelle de réponse aux clics. */
function home() { return drawHome(false); }
/** `quiet` : l'accueil est déjà affiché, on attend les nouvelles avant de le redessiner, pour qu'il ne clignote pas. */
async function drawHome(quiet: boolean) {
  if (renew()) return;
  const games = up && me ? myGames() : null, clans = up && me ? getClans() : null; clans?.catch(() => {});
  if (quiet) { try { await games; await clans?.catch(() => {}); } catch { return; } if (!atHome()) return; }
  // Au tout premier affichage, l'écran est encore vide : on laisse un instant aux parties pour arriver avec le reste.
  if (games && !document.body.querySelector('main')) { void games.then((r) => setWaiting(r.games.filter((g) => g.myTurn)), () => {}); await atMost(500, Promise.all([games, clans])); if (screen || document.body.querySelector('main')) return; }
  lobby?.close(); lobby = null;
  const solo = localGames(), list = h('div', { class: 'games' }), asked = h('div', { class: 'games' }), mine = h('div', { class: 'games' });
  const wait = h('p', { class: 'note sur-pc' }, 'Chargement de tes parties…'), dash = !!games || solo.length > 0;
  const fill = (online: GameSummary[]) => { const all = gamesPanel(me?.name, online, solo, openGame, (id) => void begin(LocalSession.open(id))); list.replaceChildren(...(all.length || !dash ? all : [noGames()])); };
  const side = [h('div', { class: 'logo' }, h('h1', {}, h('img', { src: logo720, srcset: `${logo720} 720w, ${logo1200} 1200w`, sizes: '(max-width: 640px) 100vw, 600px', width: 1200, height: 702, fetchpriority: 'high', decoding: 'sync', alt: 'LASTOMBÉ, le jeu de baston médiéval' })), h('p', {}, 'Ordres secrets, résolution simultanée. Conquiers la carte avant tes amis.')),
    up && me && !me.account && h('div', { class: 'form signin' }, h('p', {}, `Tu joues en invité sous le nom de ${me.name}. Un compte garde tes parties et tes statistiques.`),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => auth(host, home) }, 'Se connecter'), h('button', { class: 'btn strong', onclick: () => auth(host, home, 'register') }, 'Créer un compte'))),
    h('div', { class: 'stack' }, h('button', { class: 'btn primary big', onclick: () => create(!up) }, up ? 'Nouvelle partie' : 'Jouer contre l’IA'),
      up && h('button', { class: 'btn big', onclick: () => create(true) }, icon('bot'), 'Jouer en solo contre l’IA'), up && h('button', { class: 'btn big', onclick: join }, 'Rejoindre avec un code')),
    explorerButtons(() => { go('/cartes'); showMaps(); }, () => { go('/peuples'); showFolks(); }, () => { go('/coffres'); showChests(); })];
  shell(...(dash ? [h('div', { class: 'home-side' }, side), h('div', { class: 'home-main' }, asked, games && wait, list), mine] : side));
  if (!games) fill([]);
  warmMaps(solo.slice(0, 1).map((x) => x.state.settings.mapId));
  if (games) try {
    const r = await games; setWaiting(r.games.filter((g) => g.myTurn)); host.setRequests(r.requests);
    if (r.invites.length) asked.replaceChildren(h('h2', {}, plural(r.invites.length, 'invitation')), ...r.invites.map((x) => {
      const el = h('div', { class: 'form invite' }, h('div', { class: 'pic' }, modeArt(x.mode), h('p', {}, h('strong', {}, `${x.by} t’invite`), h('small', {}, [mapName(x.map), MODES[x.mode], x.names.length > 1 && 'avec ' + x.names.filter((y) => y !== x.by).join(', ')].filter(Boolean).join(' · ')))),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { try { await api('/games/' + x.code + '/invite', 'DELETE'); el.remove(); if (asked.childElementCount === 1) asked.replaceChildren(); } catch (e) { fail(e); } } }, 'Refuser'), h('button', { class: 'btn primary', onclick: () => openGame(x.code) }, 'Rejoindre')));
      return el;
    }));
    asked.prepend(...r.clans.map((x) => clanInvite(host, x, () => home())));
    void clans!.then(({ clans }) => { if (clans.length) mine.replaceChildren(h('h2', {}, clans.length > 1 ? 'Tes clans' : 'Ton clan'), ...clans.map((c) => clanRow(host, c))); }, () => {});
    fill(r.games); warmMaps(r.games.filter((g) => g.map && g.status !== 'over').slice(0, 4).map((g) => g.map!));
  } catch (e) { fail(e); if (!list.childElementCount && solo.length) fill([]); }
  wait.remove();
}

/** Demande un pseudo si besoin. Aucun mot de passe n'est exigé pour jouer. */
function identify(then: () => void | Promise<void>): void | Promise<void> {
  if (me) return then();
  const inp = h('input', { type: 'text', maxlength: 20, autocomplete: 'nickname', 'aria-label': 'Ton pseudo', placeholder: 'Ton pseudo' }) as HTMLInputElement;
  const run = async () => { try { meet((await api<{ me: Me }>('/guest', 'POST', { name: inp.value })).me); void flushSolo(); close(); then(); } catch (e) { fail(e); } };
  const close = modal('Jouer sans compte', h('form', { class: 'stack', onsubmit: (e: Event) => { e.preventDefault(); run(); } }, inp, h('button', { class: 'btn primary' }, 'Continuer en invité'), h('button', { class: 'btn', type: 'button', onclick: () => { close(); auth(host, then); } }, 'Se connecter ou créer un compte')), []);
  inp.focus();
}

const MODES = MODE_NAMES;
const MODE_HELP: Record<NewGame['mode'], string> = { conquete: 'Le dernier en jeu gagne.', collines: 'Tenir les trois collines en fin de tour donne la victoire. Chacune coûte 2 renforts par tour.', mission: 'Chacun reçoit quatre territoires éparpillés, connus de lui seul. Les tenir tous en fin de tour donne la victoire.' };
const FOGS: [NewGame['fog'], string][] = [['normal', 'Normal'], ['leger', 'Léger'], ['aucun', 'Aucun']];
const check = (label: string, help: string, on: boolean, set: (v: boolean) => void) => {
  const i = h('input', { type: 'checkbox', checked: on, onchange: () => set(i.checked) }) as HTMLInputElement;
  return h('label', { class: 'check' }, i, h('span', {}, h('strong', {}, label), h('small', {}, help)));
};

function create(solo: boolean, factions = false) {
  const n: NewGame = { mapId: store.get('map', DEFAULTS.mapId), mode: 'conquete', fog: 'normal', theme: theme(), turnHours: 72, factions, creep: true };
  if (!isMap(n.mapId)) n.mapId = DEFAULTS.mapId;
  const credit = h('div'), drawCredit = () => credit.replaceChildren(OSM.includes(n.mapId ?? '') ? osmCredit() : '');
  drawCredit(); const maps = h('div', { class: 'field' }, h('span', { class: 'label' }, 'Carte'), mapPicker(n.mapId!, (id) => { n.mapId = id; store.set('map', id); drawCredit(); if (solo) warmMaps([id]); }), credit);
  if (solo) warmMaps([n.mapId!]);
  const chosen = new Set<string>(), btn = h('button', { class: 'btn primary big' });
  const label = () => { btn.textContent = solo ? 'Commencer' : chosen.size ? `Créer et inviter ${plural(chosen.size, 'joueur')}` : 'Créer la partie'; }; label();
  btn.onclick = () => {
    if (solo) { btn.disabled = true; return void begin(LocalSession.create(n, me?.name ?? 'Toi')).finally(() => { btn.disabled = false; }); }
    identify(async () => { btn.disabled = true; try { const p = await api<Packet>('/games', 'POST', { ...n, friends: [...chosen] }); openGame(p.code); } catch (e) { fail(e); btn.disabled = false; } });
  };
  const help = h('small', { class: 'label' }, MODE_HELP[n.mode]), emblem = h('span', {}, modeArt(n.mode, 56));
  const mode = h('select', { onchange: () => { n.mode = mode.value as NewGame['mode']; help.textContent = MODE_HELP[n.mode]; emblem.replaceChildren(modeArt(n.mode, 56)); } }, Object.entries(MODES).map(([k, v]) => h('option', { value: k }, v))) as HTMLSelectElement;
  if (solo) n.players = 4;
  shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: home }, icon('back')), h('h1', { class: 'sub' }, solo ? 'Partie solo' : 'Nouvelle partie')),
    h('div', { class: 'form' }, maps,
      !solo && me && h('div', { class: 'field' }, h('span', { class: 'label' }, 'Inviter mon clan et mes amis'), picker(chosen, MAX_SEATS - 1, label, h('div', { class: 'row wrap' }, h('p', { class: 'note grow' }, 'Pas encore d’amis dans ta liste. Tu pourras aussi partager un lien juste après.'), h('button', { class: 'btn small', onclick: openFriends }, 'Ajouter des amis')))),
      solo && seg<number>('Adversaires IA', [1, 2, 3, 4].map((x) => [x, String(x)]), 3, (v) => { n.players = v + 1; }),
      h('label', { class: 'field' }, h('span', { class: 'label' }, 'Mode'), h('div', { class: 'pic' }, emblem, h('div', {}, mode, help))),
      !solo && seg<number>('Temps par tour', [...TURN_HOURS.map((x) => [x, x / 24 + ' j'] as [number, string]), [0, 'Sans limite']], 72, (v) => { n.turnHours = v || null; }),
      check('Activer les peuples', 'Chacun en choisit un parmi trois au premier tour. Équilibrés par des simulations.', n.factions, (v) => { n.factions = v; }),
      h('details', { class: 'advanced' }, h('summary', {}, icon('right', 16), 'Avancé'), h('div', { class: 'stack' },
        check('Activer les creeps', `Des neutres à ${CREEP_ARMIES} défenseurs gardent un coffre.`, !!n.creep, (v) => { n.creep = v; }),
        seg<NewGame['fog']>('Brouillard de guerre', FOGS, n.fog, (v) => { n.fog = v; }))),
      btn, solo && h('button', { class: 'btn', onclick: () => simulate(n) }, icon('bot'), 'Simuler toute la partie')));
}

/** Les IA jouent toute une partie, sous les réglages choisis, puis l'écran de fin s'ouvre avec son replay. */
async function simulate(n: NewGame) {
  let stop = false; const line = h('p', { role: 'status' }, 'Tour 1');
  shell(h('div', { class: 'form' }, h('h1', { class: 'sub' }, 'Les IA jouent la partie'), line, h('p', { class: 'note' }, 'L’une d’elles joue sous ton nom. Cette partie ne compte pas dans tes statistiques.'), h('button', { class: 'btn', onclick: () => { stop = true; void home(); } }, 'Annuler')));
  const page = document.querySelector('main');
  let ses: LocalSession | null = null; try { ses = await LocalSession.simulate(n, me?.name ?? 'Toi', (t) => { line.textContent = 'Tour ' + t; }, () => stop || !page!.isConnected); } catch (e) { fail(e); return void home(); }
  if (ses) play(ses);
}

function join() {
  const inp = h('input', { type: 'text', maxlength: 6, autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Code de la partie', placeholder: 'Code' }) as HTMLInputElement;
  const close = modal('Rejoindre une partie', h('form', { class: 'stack', onsubmit: (e: Event) => { e.preventDefault(); close(); openGame(inp.value.trim().toUpperCase()); } }, inp, h('button', { class: 'btn primary' }, 'Rejoindre')), []);
  inp.focus();
}
function openGame(code: string) {
  return identify(async () => {
    try { await api('/games/' + code + '/join', 'POST', {}); const ses = await OnlineSession.open(code); go('/g/' + code); if (ses.packet.status === 'lobby') showLobby(ses); else play(ses); }
    catch (e) { fail(e); go('/'); home(); }
  });
}
function showLobby(ses: OnlineSession) {
  lobby = ses; let busy = false;
  const quit = () => { ses.onChange = ses.onGone = () => {}; go('/'); home(); };
  const act = async (path: string, method = 'POST', body: unknown = {}) => { if (busy) return; busy = true; try { ses.packet = await api('/games/' + ses.packet.code + path, method, body); draw(); } catch (e) { fail(e); } finally { busy = false; } };
  const leave = (alone: boolean) => modal(alone ? 'Annuler la partie ?' : 'Quitter le salon ?', alone ? 'Le lien d’invitation ne marchera plus.' : 'Tu pourras revenir avec le lien tant que la partie n’a pas commencé.', [{ label: alone ? 'Annuler la partie' : 'Quitter', run: async () => { try { await api('/games/' + ses.packet.code + '/leave', 'POST', {}); quit(); } catch (e) { fail(e); } } }, { label: 'Rester', primary: true }]);
  const invite = () => {
    const chosen = new Set<string>(), p = ses.packet, close = modal('Inviter des joueurs', h('div', { class: 'stack' }, picker(chosen, MAX_SEATS, () => {}, h('p', { class: 'note' }, 'Aucun autre ami à inviter. Partage le lien, ou ajoute des amis depuis la page Amis.'), [...p.seats.map((x) => x.name), ...(p.invited ?? [])]),
      h('button', { class: 'btn primary', onclick: () => { close(); if (chosen.size) act('/invite', 'POST', { friends: [...chosen] }); } }, 'Inviter')), []);
  };
  const draw = () => {
    const p = ses.packet; if (p.status !== 'lobby') { ses.onGone = () => {}; return play(ses); }
    setTheme(p.theme); const n = p.seats.length, wait = p.invited ?? [], alone = p.seats.filter((x) => !x.bot).length === 1;
    shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: quit }, icon('back')), h('h1', { class: 'sub' }, 'Partie ' + p.code)),
      h('div', { class: 'form' }, h('div', { class: 'pic' }, modeArt(p.settings.mode), h('p', { class: 'note' }, [mapName(p.settings.mapId), MODES[p.settings.mode], p.settings.creep && 'Creeps', p.settings.factions && 'Peuples', p.settings.fog !== 'normal' && 'Brouillard : ' + FOGS.find(([k]) => k === p.settings.fog)![1].toLowerCase(), p.turnHours ? `${p.turnHours / 24} j par tour` : 'Sans limite de temps'].filter(Boolean).join(' · '))),
        h('ol', { class: 'lobby' }, p.seats.map((x, i) => h('li', { class: 'p' + i }, crest(x, 36), h('span', { class: 'grow' }, x.name), x.bot && h('small', {}, 'IA'), i === p.me && h('small', {}, 'toi'), p.host && i !== p.me && h('button', { class: 'ib sm', 'aria-label': `Retirer ${x.name}`, onclick: () => act('/remove', 'POST', { seat: i, name: x.name }) }, icon('close', 16)))),
          wait.map((x) => h('li', { class: 'asked' }, h('i', {}), h('span', { class: 'grow' }, x), h('small', {}, 'invité, en attente')))),
        n < MAX_SEATS && h('div', { class: 'row wrap adds' }, h('button', { class: 'btn', onclick: invite }, icon('user'), 'Inviter un ami'), h('button', { class: 'btn', onclick: () => shareGame(p.code) }, icon('share'), 'Partager le lien'), p.host && h('button', { class: 'btn', onclick: () => act('/bot') }, icon('bot'), 'Ajouter une IA')),
        p.host ? [h('button', { class: 'btn big primary', disabled: n < 2, onclick: () => ses.start().catch(fail) }, n < 2 ? 'Commencer' : `Commencer à ${n}`), h('p', { class: 'note' }, n < 2 ? 'Invite un ami ou ajoute une IA pour commencer.' : wait.length ? 'Tu peux commencer sans attendre les invités : ils ne pourront plus rejoindre.' : `La partie s’adapte aux joueurs présents, ${MAX_SEATS} au maximum.`)]
          : h('p', { class: 'note' }, `La partie commence quand son créateur la lance. ${MAX_SEATS} joueurs au maximum.`),
        h('button', { class: 'btn link', onclick: () => leave(alone) }, alone ? 'Annuler la partie' : 'Quitter le salon')));
    paint(p.seats); // après la page, qui rétablit les couleurs du thème
  };
  ses.onGone = () => { toast('Tu n’es plus dans cette partie'); quit(); };
  ses.onChange = draw; draw();
}

/** Ouvre la prochaine partie qui m'attend, d'où que l'on soit : page, salon ou autre partie. */
function jump(code: string) {
  if (lobby) { lobby.onChange = lobby.onGone = () => {}; lobby.close(); lobby = null; }
  if (screen) { screen.destroy(); screen = null; }
  return openGame(code);
}

async function notif() {
  const st = await pushState();
  if (st === 'impossible') return void modal('Notifications', h('p', {}, /iPhone|iPad/.test(navigator.userAgent) ? 'Sur iPhone, ajoute d’abord LASTOMBÉ à l’écran d’accueil (Partager, puis « Sur l’écran d’accueil »), ouvre-le depuis cette icône et reviens ici.' : 'Ce navigateur ne prend pas en charge les notifications.'));
  if (st === 'active') return void modal('Notifications', 'Tu es prévenu sur cet appareil à chaque nouveau tour.', [{ label: 'Désactiver', run: () => disablePush().then(() => toast('Notifications coupées'), fail) }, { label: 'Fermer', primary: true }]);
  try { await enablePush(); toast('Tu seras prévenu à chaque nouveau tour'); } catch (e) { fail(e); }
}

/** Après une mise à jour, la partie ouverte revient avec le même cadrage. Une partie solo n'a pas d'adresse : elle ne reviendrait pas seule. */
const RESUME = 'esur:reprise';
let resume: GameScreen['mark'] | null = null;
const keep = () => { try { if (screen) sessionStorage.setItem(RESUME, JSON.stringify(screen.mark)); } catch { /* stockage indisponible : la partie rouvre cadrée sur ses territoires */ } };
/** Les écrans sans adresse (création, simulation) seraient perdus : on attend d'en sortir. */
const safe = () => !document.querySelector('.veil, .cine') && (screen ? screen.calm : location.pathname !== '/' || !!document.querySelector('.logo'));

function route() {
  screen?.destroy(); screen = null; lobby?.close(); lobby = null;
  const m = location.pathname.match(/^\/g\/([A-Z0-9]{4,6})$/i);
  const g = location.pathname.match(/^\/profil(?:\/partie\/(\d+))?$/);
  const f = location.pathname.match(/^\/ami\/([a-f0-9]{20})$/);
  const k = location.pathname.match(/^\/clan\/([a-f0-9]{16})$/), kl = location.pathname.match(/^\/clan\/rejoindre\/([a-f0-9]{20})$/);
  const c = location.pathname.match(/^\/cartes(?:\/(\w+))?$/);
  if (c) return showMaps(c[1]);
  if (location.pathname === '/peuples') return showFolks();
  if (location.pathname === '/simulation') { history.replaceState(null, '', '/'); return void simulate({ mapId: 'japon', mode: 'conquete', fog: 'normal', theme: theme(), turnHours: null, players: 4, factions: true, creep: true }); }
  if (location.pathname === '/coffres') return showChests();
  if (up && f) { home(); return identify(() => void acceptLink(host, f[1])); }
  if (up && kl) { home(); return identify(() => void joinClan(host, kl[1])); }
  if (up && me && k) return void clanPage(host, k[1]);
  if (up && me && location.pathname === '/clans') return void clansPage(host);
  if (up && me && location.pathname === '/amis') return void friendsPage(host);
  const ks = location.pathname.match(/^\/clan\/([a-f0-9]{16})\/stats$/);
  if (up && me && ks) return openClanStats(host, ks[1], false);
  const j = location.pathname.match(/^\/joueur\/([a-f0-9]{16})$/);
  if (up && j) { if (!me) void home(); return identify(() => void playerPage(host, j[1])); }
  if (up && me && location.pathname === '/classement') return void rankingPage(host);
  if (up && me && g) return void (g[1] ? past(host, Number(g[1])) : profile(host));
  if (up && m) openGame(m[1].toUpperCase()); else home();
}
(async () => {
  setTheme(theme()); const pics = ready([cadre, ...(location.pathname === '/' ? EXPLORER_ART.map((x) => `/icones/${x}.webp`) : [])]);
  const s = await serverUp(); up = s.up; if (up) meet(s.me);
  await Promise.all([pics, me && atMost(300, Object.assign(new Image(), { src: crestSrc(me) }).decode())]);
  try { resume = JSON.parse(sessionStorage.getItem(RESUME) ?? 'null'); sessionStorage.removeItem(RESUME); } catch { /* idem */ }
  stayFresh(safe, keep); startWaiting({ on: () => up && !!me, open: jump });
  if (up && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  if (up) addEventListener('popstate', route);
  // De retour sur l'accueil : invitations et tours ont pu arriver entre-temps.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && up && me && atHome()) void drawHome(true); });
  if (up && me) void flushSolo();
  const solo = resume?.local && location.pathname === '/' ? await LocalSession.open(resume.code).catch(() => null) : null; if (solo) play(solo); else route();
})();
