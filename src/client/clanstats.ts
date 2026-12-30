import './clanstats.css';
import { FACTIONS } from '../engine/engine';
import { ENOUGH, NO_FILTER, keep, reportOf, type Aim, type Bond, type ClanGame, type ClanStats, type Filter, type Relation, type Report } from '../engine/clanstats';
import { anecdotesOf, recordsOf, type Anecdote, type ClanRecord } from '../engine/records';
import type { Film } from '../engine/film';
import { COLORS, assignColors } from '../engine/look';
import { MODE_NAMES } from '../engine/protocol';
import { folkArt } from './art';
import { banner } from './banner';
import { cardImage, shareImage, sheetImage, type Hero } from './carton';
import { crest } from './crest';
import { mapName, tryMaps } from './cartes';
import { openFilm } from './game';
import type { Host } from './profile';
import { api } from './session';
import { h, icon, modal, plural, s, store } from './ui';

type Tab = 'scores' | 'rivalites' | 'records' | 'peuples';
type Metric = 'hits' | 'kill' | 'rate' | 'index';
const TABS: [Tab, string][] = [['scores', 'Scores'], ['rivalites', 'Rivalités'], ['records', 'Records'], ['peuples', 'Peuples et cartes']];
const METRICS: Record<Metric, [string, string]> = {
  hits: ['Attaques', 'Nombre d’attaques lancées par le joueur de la ligne contre celui de la colonne.'],
  kill: ['Armées tuées', 'Armées de la colonne tuées par les attaques de la ligne.'],
  rate: ['Préférence', 'Quand il pouvait attaquer ce joueur ou un autre, à quelle fréquence il l’a choisi, lui.'],
  index: ['Acharnement', '×1 : il l’attaque autant que leurs frontières le laissent prévoir. ×2 : deux fois plus. ×0,5 : deux fois moins.'],
};
const num = (n: number) => n.toLocaleString('fr-FR'), dec = (n: number, d = 1) => n.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) + ' %' : '–');
const times = (n: number) => '×' + n.toLocaleString('fr-FR', { maximumFractionDigits: n < 10 ? 1 : 0 });
const date = (t: number, long = false) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: long ? 'long' : 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
/** Hostile, pacifique ou neutre : ce que disent les choix de cible des deux joueurs réunis. */
const lean = (r: Relation): 'chaud' | 'froid' | 'neutre' => { const p = r.ab.pick + r.ba.pick, e = r.ab.exp + r.ba.exp; return r.ab.opp + r.ba.opp < ENOUGH.picks || Math.max(r.ab.games, r.ba.games) < ENOUGH.games || !e ? 'neutre' : p / e >= 1.2 ? 'chaud' : p / e <= 0.8 ? 'froid' : 'neutre'; };

/** Les statistiques d'un clan : scores, rivalités, peuples et cartes, sur ses parties en ligne terminées. */
export async function clanStatsPage(host: Host, id: string, back: () => void) {
  const root = h('div', { class: 'clst' }, h('p', { class: 'note' }, 'Chargement…')), title = h('h1', { class: 'sub grow' }, 'Statistiques');
  host.page('home', h('div', { class: 'clst-page' }, h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour au clan', onclick: back }, icon('back')), title), root));
  let data: ClanStats; const load = () => api<ClanStats>(`/clans/${id}/stats`);
  try { data = await load(); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message), h('button', { class: 'btn', onclick: () => clanStatsPage(host, id, back) }, 'Réessayer')); return; }
  await tryMaps(data.games.map((g) => g.map)); // les records nomment des régions
  if (!root.isConnected) return;
  title.textContent = `Statistiques · ${data.clan.name}`; title.before(banner(data.clan, 44));
  let tab = store.get<Tab>('clan:onglet', 'scores'), metric: Metric = 'hits', filter: Filter = { ...NO_FILTER };
  if (!TABS.some(([k]) => k === tab)) tab = 'scores';
  const body = h('div', { class: 'clst' }), head = h('div', { class: 'clst' });
  /** Couleur d'un membre : la sienne si elle est libre, la même dans toute la page. */
  let tints: string[] = [];
  const who = (m: number) => data.members[m], name = (m: number) => (who(m).me ? 'Toi' : who(m).name), face = (m: number, size = 28) => crest(who(m), size, true), tint = (m: number) => ({ '--c': tints[m] });
  const person = (m: number, size = 28) => h('span', { class: 'withcrest' }, face(m, size), h('span', {}, name(m)));

  const chips = (label: string, opts: [string, string][], on: string, pick: (k: string) => void) => h('div', { class: 'seg', role: 'group', 'aria-label': label }, opts.map(([k, l]) => h('button', { type: 'button', class: k === on ? 'on' : '', 'aria-pressed': String(k === on), onclick: () => pick(k) }, l)));
  const drop = (label: string, opts: [string, string][], on: string, pick: (v: string) => void) => { const el = h('select', { 'aria-label': label, onchange: () => pick(el.value) }, opts.map(([v, l]) => h('option', { value: v }, l))) as HTMLSelectElement; el.value = on; return el; };
  const set = (f: Partial<Filter>) => { filter = { ...filter, ...f }; draw(); };
  const uses = (f: (g: ClanGame) => string) => [...new Set(data.games.map(f))];

  function draw() {
    const now = Date.now(), r = reportOf(data.members.length, data.games.filter((g) => keep(g, filter, now))), old = r.games.length - r.filmed;
    const lone = r.maps.length;
    head.replaceChildren(
      h('div', { class: 'clst-filters' },
        drop('Période', [['0', 'Depuis toujours'], ['30', '30 derniers jours'], ['7', '7 derniers jours']], String(filter.days), (v) => set({ days: +v })),
        drop('Carte', [['', 'Toutes les cartes'], ...uses((g) => g.map).map((k): [string, string] => [k, mapName(k)])], filter.map, (v) => set({ map: v })),
        drop('Mode', [['', 'Tous les modes'], ...uses((g) => g.mode).map((k): [string, string] => [k, MODE_NAMES[k as ClanGame['mode']] ?? k])], filter.mode, (v) => set({ mode: v })),
        drop('Présence d’IA', [['tous', 'Avec ou sans IA'], ['sans', 'Sans IA'], ['avec', 'Avec des IA']], filter.bots, (v) => set({ bots: v as Filter['bots'] }))),
      h('div', { class: 'tiles' }, ([[r.games.length, r.games.length > 1 ? 'parties communes' : 'partie commune'], [r.hits, r.hits > 1 ? 'attaques entre vous' : 'attaque entre vous'], [r.dead, r.dead > 1 ? 'armées tombées' : 'armée tombée'], [lone, lone > 1 ? 'cartes jouées' : 'carte jouée']] as [number, string][]).map(([n, l]) => h('div', { class: 'tile' }, h('strong', {}, num(n)), h('span', {}, l)))),
      h('div', { class: 'clst-tabs' }, chips('Rubrique', TABS, tab, (k) => { tab = k as Tab; store.set('clan:onglet', k); draw(); })));
    if (!r.games.length) return body.replaceChildren(h('section', { class: 'form' }, h('p', {}, data.games.length ? 'Aucune partie ne correspond à ces filtres.' : 'Aucune partie terminée entre membres du clan pour l’instant. Il en faut une, en ligne, avec au moins deux d’entre vous.'), data.games.length > 0 && h('button', { class: 'btn', onclick: () => set(NO_FILTER) }, 'Effacer les filtres')));
    body.replaceChildren(...(tab === 'scores' ? scores(r) : tab === 'rivalites' ? rivalries(r, old) : tab === 'records' ? feats(r) : folks(r)));
  }

  // ---------- Scores ----------
  function scores(r: Report) {
    const th = (full: string, short = full, cls = '') => h('th', { scope: 'col', class: cls }, h('span', { class: 'long' }, full), h('span', { class: 'court', 'aria-label': full }, short));
    return [
      h('section', { class: 'form' }, h('h2', {}, 'Le classement du clan'), h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, th('Joueur'), th('Parties', 'Jouées'), th('Victoires', 'Vict.'), th('Réussite', '%'), th('Place moyenne', 'Place'), th('Devant les autres', 'Devant'))),
        h('tbody', {}, r.scores.map((x, i) => h('tr', { class: who(x.m).me ? 'moi' : '' }, h('th', { scope: 'row' }, h('span', { class: 'row' }, person(x.m), x.wins > 0 && i === 0 && h('span', { class: 'clst-roi', title: 'En tête du clan' }, icon('couronne', 17)))), h('td', {}, num(x.games)), h('td', {}, num(x.wins)), h('td', {}, pct(x.wins, x.games)), h('td', {}, x.avgRank === null ? '–' : dec(x.avgRank)), h('td', {}, pct(x.ahead, x.ahead + x.behind))))))),
        h('p', { class: 'note' }, '« Devant » : part des duels au classement final gagnés contre les autres membres. Un abandon passe derrière ceux qui sont restés.')),
      h('section', { class: 'form' }, h('h2', {}, 'Qui finit devant qui'), h('p', { class: 'note' }, 'Combien de fois le joueur de la ligne a fini devant celui de la colonne, sur leurs parties communes.'),
        grid((a, b) => { const x = r.relations.find((q) => (q.a === a && q.b === b) || (q.a === b && q.b === a)); if (!x) return null; const n = x.a === a ? x.aheadA : x.aheadB, share = n / x.games; return { text: `${n} / ${x.games}`, heat: share > 0.5 ? (share - 0.5) * 1.6 : 0, tone: 'or', label: `${name(a)} devant ${name(b)} : ${n} fois sur ${x.games}`, open: () => dossier(x) }; })),
    ];
  }

  type Cell = { text: string; heat: number; tone: 'chaud' | 'froid' | 'or'; label: string; open: () => void; faint?: boolean } | null;
  /** Un tableau croisé des membres. Chaque case ouvre le dossier des deux joueurs. */
  function grid(cell: (a: number, b: number) => Cell) {
    const all = data.members.map((_, m) => m);
    return h('div', { class: 'scroll' }, h('table', { class: 'clst-grid' }, h('thead', {}, h('tr', {}, h('td', {}), all.map((b) => h('th', { scope: 'col', title: who(b).name }, face(b, 26), h('span', {}, name(b)))))),
      h('tbody', {}, all.map((a) => h('tr', {}, h('th', { scope: 'row' }, person(a, 26)), all.map((b) => { const c = a === b ? null : cell(a, b); return h('td', {}, c ? h('button', { class: `clst-cell ${c.tone}${c.faint ? ' faint' : ''}`, title: c.label, 'aria-label': c.label, style: { '--k': Math.round(Math.min(1, Math.max(0, c.heat)) * 78) + '%' }, onclick: c.open }, c.text) : h('span', { class: 'clst-cell vide', 'aria-hidden': 'true' }, a === b ? '' : '·')); }))))));
  }

  // ---------- Rivalités ----------
  const BONDS: Record<Bond, [string, (r: Relation) => string]> = {
    jures: ['Ennemis jurés', () => 'Chacun choisit l’autre plus souvent que la carte ne l’explique. C’est réciproque.'],
    obsession: ['Obsession', (r) => { const by = r.by!, x = by === r.a ? r.ab : r.ba; return `${name(by)} ${who(by).me ? 'attaques' : 'attaque'} ${name(x.b)} ${dec(x.index!)} fois ce que leurs frontières laissent prévoir.`; }],
    pacte: ['Pacte de non-agression\u00a0?', () => 'Ils ont souvent l’occasion de s’attaquer, et choisissent presque toujours quelqu’un d’autre.'],
    froide: ['Guerre froide', (r) => `${plural(r.turns, 'tour')} de frontière commune, ${r.war ? plural(r.war, 'seul', 'seulement') + ' à se battre' : 'pas une attaque'}.`],
    maudits: ['Voisins maudits', () => 'Une fois sur deux ou plus, ils se battent dès les trois premiers tours.'],
    ordinaire: ['Rivalité ordinaire', () => 'Ils se battent, sans préférence marquée.'],
    attente: ['À suivre', () => 'Pas encore assez de tours enregistrés pour leur coller une étiquette.'],
  };
  const bond = (r: Relation) => h('b', { class: `clst-bond ${r.bond}` }, BONDS[r.bond][0]);

  function rivalries(r: Report, old: number) {
    if (!r.filmed) return [h('section', { class: 'form' }, h('h2', {}, 'Pas encore de combats à analyser'), h('p', {}, 'Les combats sont enregistrés depuis le 28 décembre 2026. La prochaine partie terminée entre vous remplira cette page.'))];
    const top = r.relations.find((x) => x.heat !== null && x.turns >= 3 && x.ab.hits + x.ba.hits > 0);
    const matrix = h('div'), help = h('p', { class: 'note' }), seg = h('div', { class: 'clst-metric' });
    const fill = () => {
      seg.replaceChildren(chips('Mesure', (Object.keys(METRICS) as Metric[]).map((k) => [k, METRICS[k][0]]), metric, (k) => { metric = k as Metric; fill(); })); help.textContent = METRICS[metric][1] + (metric === 'index' || metric === 'rate' ? ' En pâle : trop peu de choix observés pour conclure.' : '');
      const aims = r.relations.flatMap((x) => [x.ab, x.ba].map((d) => ({ x, d }))), max = Math.max(1, ...aims.map(({ d }) => (metric === 'kill' ? d.kill : d.hits)));
      matrix.replaceChildren(grid((a, b) => {
        const f = aims.find(({ d }) => d.a === a && d.b === b); if (!f || !f.x.filmed) return null; const { x, d } = f, open = () => dossier(x), pair = `${name(a)} contre ${name(b)} : `;
        if (metric === 'hits' || metric === 'kill') { const v = d[metric]; return { text: num(v), heat: v / max, tone: 'chaud', label: pair + (metric === 'hits' ? plural(v, 'attaque') : plural(v, 'armée tuée', 'armées tuées')), open }; }
        if (d.index === null) return { text: '–', heat: 0, tone: 'chaud', faint: true, label: pair + 'aucun choix observé', open };
        const g = Math.log2(Math.max(0.25, Math.min(4, d.index))), tone = g >= 0 ? 'chaud' : 'froid';
        return { text: metric === 'rate' ? pct(d.pick, d.opp) : times(d.index), heat: d.solid ? Math.abs(g) / 1.3 : 0, tone, faint: !d.solid, label: `${pair}choisi ${d.pick} fois sur ${d.opp}, attendu ${dec(d.exp)}`, open };
      }));
    };
    fill();
    return [
      h('div', { class: 'clst-duo' },
        h('section', { class: 'form' }, h('h2', {}, 'La carte des relations'), graph(r)),
        h('section', { class: 'form clst-top' }, h('h2', {}, 'Rivalité n° 1'), top ? versus(top) : h('p', {}, 'Personne ne s’est encore vraiment battu. Quelle politesse.'), top && h('button', { class: 'btn primary', onclick: () => dossier(top) }, 'Ouvrir le dossier'))),
      h('section', { class: 'form' }, h('h2', {}, 'Qui attaque qui ?'), seg, help, matrix),
      h('section', { class: 'form' }, h('h2', {}, 'Tous les duos'), h('div', { class: 'games' }, r.relations.map((x) => h('button', { class: 'gamerow clst-pair', onclick: () => dossier(x) }, face(x.a, 30), face(x.b, 30), h('span', { class: 'grow' }, h('strong', {}, `${name(x.a)} et ${name(x.b)}`), h('small', {}, BONDS[x.bond][0])), h('em', {}, x.heat === null ? '–' : x.heat, h('small', {}, '/ 100'))))),
        h('p', { class: 'note' }, 'La note sur 100 est la part des tours passés à se battre parmi ceux où les deux joueurs ont une frontière commune. Avec peu de tours, elle est ramenée vers la moyenne du clan.'),
        old > 0 && h('p', { class: 'note' }, `${plural(old, 'partie')} d’avant l’enregistrement des combats (28 décembre 2026) ${old > 1 ? 'comptent' : 'compte'} dans les scores, pas ici.`),
        h('p', { class: 'note' }, 'Les tours joués par l’IA à la place d’un joueur parti ne lui sont pas attribués. Une étiquette décrit le jeu, elle ne prouve rien.')),
    ];
  }
  function versus(r: Relation) {
    return h('div', { class: 'clst-vs' }, h('div', {}, face(r.a, 74), h('strong', {}, name(r.a))), h('div', { class: 'clst-note' }, h('b', {}, r.heat ?? '–'), h('small', {}, 'sur 100')), h('div', {}, face(r.b, 74), h('strong', {}, name(r.b))),
      h('p', {}, bond(r), h('span', {}, BONDS[r.bond][1](r))),
      h('ul', {}, ([[r.ab.hits + r.ba.hits, 'attaques'], [r.ab.kill + r.ab.lost + r.ba.kill + r.ba.lost, 'armées tombées'], [`${r.fought} / ${r.filmed}`, 'parties avec combat']] as [number | string, string][]).map(([v, l]) => h('li', {}, h('b', {}, typeof v === 'number' ? num(v) : v), ' ' + l))));
  }
  /** Les membres en cercle, toujours à la même place. Un trait par duo qui s'est croisé ; un appui ouvre son dossier. */
  function graph(r: Report) {
    const n = data.members.length, W = 440, H = 360, spot = (m: number): [number, number] => { const a = (2 * Math.PI * m) / n - Math.PI / 2 + (n === 4 ? Math.PI / 4 : n === 2 ? Math.PI / 2 : 0); const k = n === 4 ? 1.25 : 1; return [W / 2 + Math.cos(a) * 165 * k, H / 2 - 10 + Math.sin(a) * 122 * k]; };
    const max = Math.max(1, ...r.relations.map((x) => x.ab.hits + x.ba.hits)), links = r.relations.filter((x) => x.filmed).sort((x, y) => x.ab.hits + x.ba.hits - y.ab.hits - y.ba.hits);
    const lines = links.map((x) => {
      const [x1, y1] = spot(x.a), [x2, y2] = spot(x.b), hits = x.ab.hits + x.ba.hits, label = `${name(x.a)} et ${name(x.b)} : ${plural(hits, 'attaque')}, ${BONDS[x.bond][0].toLowerCase()}`, k = x.b - x.a === 1 || x.b - x.a === n - 1 ? 0.5 : 0.36, open = () => dossier(x);
      const g = s('g', { class: `lien ${lean(x)}`, 'data-a': x.a, 'data-b': x.b, tabindex: 0, role: 'button', 'aria-label': label }, s('title', {}, label), s('line', { class: 'prise', x1, y1, x2, y2 }), s('line', { class: 'trait', x1, y1, x2, y2, 'stroke-width': hits ? 2.5 + (hits / max) * 11 : 1.5 }),
        ...(hits && n < 7 ? [s('g', { transform: `translate(${x1 + (x2 - x1) * k} ${y1 + (y2 - y1) * k})` }, s('rect', { x: -17, y: -12, width: 34, height: 24, rx: 5 }), s('text', { y: 5.5 }, String(hits)))] : []));
      g.addEventListener('click', open); g.addEventListener('keydown', (e) => { const k = (e as KeyboardEvent).key; if (k === 'Enter' || k === ' ') { e.preventDefault(); open(); } }); return g;
    });
    const box = h('div', { class: 'clst-graph' }, s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': 'Relations entre les membres' }, ...lines));
    const light = (m: number | null) => lines.forEach((l) => l.classList.toggle('off', m !== null && l.dataset.a !== String(m) && l.dataset.b !== String(m)));
    data.members.forEach((_, m) => { const [x, y] = spot(m); box.append(h('span', { class: 'clst-node', style: { left: (x / W) * 100 + '%', top: (y / H) * 100 + '%', ...tint(m) }, onpointerenter: () => light(m), onpointerleave: () => light(null) }, face(m, 52), h('b', {}, name(m)))); });
    return h('div', { class: 'stack' }, box, h('ul', { class: 'clst-keys' }, h('li', { class: 'chaud' }, h('i', {}), 'S’attaquent plus que prévu'), h('li', { class: 'froid' }, h('i', {}), 'S’évitent'), h('li', { class: 'neutre' }, h('i', {}), 'Rien de net')), h('p', { class: 'note' }, 'Plus le trait est épais, plus il y a eu d’attaques. Touche un trait pour ouvrir le dossier.'));
  }

  function dossier(r: Relation) {
    const line = (label: string, f: (d: Aim) => string | number) => h('tr', {}, h('td', {}, f(r.ab)), h('th', { scope: 'row' }, label), h('td', {}, f(r.ba))), seen = r.filmed > 0;
    const big = [r.ab, r.ba].filter((d) => d.top).sort((x, y) => y.top![3] + y.top![4] - x.top![3] - x.top![4])[0];
    const choice = (d: Aim) => (d.index === null ? '–' : times(d.index)), range = (d: Aim) => d.index !== null && h('li', {}, `${name(d.a)} ${who(d.a).me ? 'as' : 'a'} choisi ${name(d.b)} ${d.pick} fois sur ${d.opp}, contre ${dec(d.exp)} attendues, dans ${plural(d.games, 'partie')}.${d.games > 1 ? ` Fourchette probable : ${times(d.low)} à ${times(d.high)}.` : ''}${d.solid ? '' : ' Trop peu pour conclure.'}`);
    const war = (g: ClanGame) => { const n = (a: number, b: number) => g.duels!.find((d) => d.a === a && d.b === b)?.hits ?? 0; return g.duels ? `${name(r.a)} ${n(r.a, r.b)} attaques, ${name(r.b)} ${n(r.b, r.a)}` : 'combats non enregistrés'; };
    const first = (g: ClanGame) => { const s = g.seats.filter((x) => x.m === r.a || x.m === r.b).sort((x, y) => Number(x.quit) - Number(y.quit) || x.rank - y.rank); return s[0].rank === s[1].rank && s[0].quit === s[1].quit ? 'à égalité' : `${name(s[0].m)} devant`; };
    const clash = (g: ClanGame) => g.duels!.filter((d) => d.top && [d.a, d.b].includes(r.a) && [d.a, d.b].includes(r.b)).sort((x, y) => y.top![3] + y.top![4] - x.top![3] - x.top![4])[0]?.top?.[0];
    const close = modal(`${name(r.a)} contre ${name(r.b)}`, h('div', { class: 'stack clst-dossier' },
      h('div', { class: 'clst-vs' }, h('div', {}, face(r.a, 60)), h('div', { class: 'clst-note' }, h('b', {}, r.heat ?? '–'), h('small', {}, 'sur 100')), h('div', {}, face(r.b, 60)), h('p', {}, bond(r), h('span', {}, BONDS[r.bond][1](r))), seen && h('div', { class: 'large' }, shareBtn('Partager ce dossier en image', () => shareDuel(r)))),
      h('table', { class: 'clst-face' }, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, name(r.a)), h('td', {}), h('th', { scope: 'col' }, name(r.b)))), h('tbody', {},
        h('tr', {}, h('td', {}, r.aheadA), h('th', { scope: 'row' }, `Devant, sur ${plural(r.games, 'partie')}`), h('td', {}, r.aheadB)),
        seen && [line('Attaques', (d) => num(d.hits)), line('Réussies', (d) => pct(d.won, d.hits)), line('Armées envoyées', (d) => num(d.sent)), line('Armées tuées en attaquant', (d) => num(d.kill)), line('Préférence', (d) => pct(d.pick, d.opp)), line('Acharnement', choice), line('Riposte au tour suivant', (d) => (d.due ? `${d.back} / ${d.due}` : '–'))])),
      seen && h('p', {}, `${plural(r.turns, 'tour')} de frontière commune, dont ${r.war} de guerre.`, big?.top && ` Plus gros combat : ${name(big.a)} ${who(big.a).me ? 'envoies' : 'envoie'} ${plural(big.top[2], 'armée')} contre ${name(big.b)} au tour ${big.top[0]}, ${plural(big.top[3] + big.top[4], 'mort')} au total, région ${big.top[5] ? 'prise' : 'défendue'}.`),
      (r.ab.index !== null || r.ba.index !== null) && h('details', { class: 'advanced' }, h('summary', {}, icon('right', 16), 'D’où viennent ces chiffres ?'), h('ul', { class: 'plain' }, range(r.ab), range(r.ba), h('li', {}, 'Un choix compte quand une région attaque un joueur alors qu’elle en touche au moins deux. L’attendu dépend du nombre de régions que chacun a autour d’elle.'))),
      h('strong', {}, 'Leurs parties'), h('ul', { class: 'clst-list' }, r.list.slice(0, 30).map((g) => h('li', {}, h('span', { class: 'grow' }, h('b', {}, `${mapName(g.map)}, ${date(g.ended)}`), h('small', {}, `${first(g)} · ${war(g)}`)),
        g.code && g.duels && h('button', { class: 'btn small', 'aria-label': `Revoir la partie du ${date(g.ended, true)}`, onclick: () => { close(); void openFilm(() => api<Film>(`/games/${g.code}/replay`), clash(g)); } }, icon('play', 16), 'Revoir')))),
      r.list.length > 30 && h('p', { class: 'note' }, `Les 30 plus récentes sur ${r.list.length}.`)));
  }

  // ---------- Records, anecdotes et images à partager ----------
  const real = () => data.members.map((m) => m.name), hero = (m: number): Hero => ({ ...who(m), tint: tints[m] });
  /** Ce que couvrent les chiffres : écrit sur les images, qui voyagent sans la page. */
  const scope = () => [filter.days ? `${filter.days} derniers jours` : 'Depuis toujours', filter.map && mapName(filter.map), filter.mode && (MODE_NAMES[filter.mode as ClanGame['mode']] ?? filter.mode), filter.bots === 'sans' ? 'sans IA' : filter.bots === 'avec' && 'avec des IA'].filter(Boolean).join(', ');
  const file = (x: string) => `lastombe-${x}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const place = (x: ClanRecord) => `${mapName(x.game.map)}, ${x.turn ? `tour ${x.turn}, ` : ''}${date(x.game.ended)}`;
  const shareBtn = (label: string, run: () => void) => h('button', { class: 'btn small', 'aria-label': label, title: label, onclick: run }, icon('share', 16), 'Image');
  const shareRecord = (x: ClanRecord) => shareImage(x.title, file(x.title), () => cardImage(data.clan, { over: x.shame ? 'Mur de la honte' : 'Records du clan', title: x.title, value: num(x.value), unit: x.unit, text: x.text, foot: place(x), people: x.people.map(hero) }));
  const shareAnecdote = (x: Anecdote) => shareImage(x.title, file(x.title), () => cardImage(data.clan, { over: 'Anecdote du clan', title: x.title, text: x.text, foot: scope(), people: x.people.map(hero) }));
  const shareDuel = (r: Relation) => { const n = real(); return shareImage(`${n[r.a]} contre ${n[r.b]}`, file(`${n[r.a]}-${n[r.b]}`), () => cardImage(data.clan, { over: 'Dossier de rivalité', title: BONDS[r.bond][0], value: r.heat === null ? '–' : String(r.heat), unit: 'sur 100', text: `${[r.ab, r.ba].map((d) => `${n[d.a]} attaque ${num(d.hits)} fois et tue ${plural(d.kill, 'armée')}.`).join(' ')} ${plural(r.war, 'tour')} de guerre sur ${r.turns} de frontière commune.`, foot: `${plural(r.filmed, 'partie enregistrée', 'parties enregistrées')}. ${scope()}`, people: [hero(r.a), hero(r.b)] })); };

  function feats(r: Report) {
    const names = real(), all = recordsOf(r.games, names), facts = anecdotesOf(r, names), fresh = r.games.some((g) => g.duels && !g.feats), top = r.relations.find((x) => x.heat !== null && x.turns >= 3 && x.ab.hits + x.ba.hits > 0);
    const card = (x: ClanRecord) => h('li', {}, h('div', { class: 'clst-feat' }, h('div', { class: 'clst-faces' }, x.people.length ? x.people.map((m) => face(m, 40)) : icon('hourglass', 34)), h('div', { class: 'grow' }, h('h3', {}, x.title), h('p', { class: 'clst-value' }, h('b', {}, num(x.value)), ' ' + x.unit))), h('p', {}, x.text), h('div', { class: 'row' }, h('small', { class: 'grow' }, place(x)),
      x.game.code && x.game.duels && h('button', { class: 'btn small', 'aria-label': `Revoir : ${x.title}`, onclick: () => void openFilm(() => api<Film>(`/games/${x.game.code}/replay`), x.turn || undefined) }, icon('play', 16), 'Revoir'), shareBtn(`Partager : ${x.title}`, () => shareRecord(x))));
    const wall = (title: string, list: ClanRecord[]) => list.length > 0 && h('section', { class: 'form' }, h('h2', {}, title), h('ul', { class: 'clst-feats' }, list.map(card)));
    const best = [...all.filter((x) => !x.shame).slice(0, 3), ...all.filter((x) => x.shame).slice(0, 3)];
    const sheet = () => shareImage('Le carnet du clan', file(`carnet-${data.clan.name}`), () => sheetImage(data.clan, { sub: scope(), tiles: [[num(r.games.length), r.games.length > 1 ? 'parties' : 'partie'], [num(r.hits), 'attaques entre membres'], [num(r.dead), 'armées tombées']], duel: top && { a: hero(top.a), b: hero(top.b), note: String(top.heat), label: BONDS[top.bond][0] },
      rows: best.map((x) => ({ title: x.title, value: num(x.value), unit: x.unit, who: `${x.people.length ? x.people.map((m) => names[m]).join(x.kind === 'guerre' || x.kind === 'paix' ? ' et ' : ' contre ') + ', ' : ''}${mapName(x.game.map)}`, people: x.people.map(hero) })), quote: facts[0] }));
    return [
      h('section', { class: 'form clst-share' }, h('div', { class: 'grow' }, h('h2', {}, 'Le carnet du clan'), h('p', { class: 'note' }, 'Totaux, rivalité n° 1 et records en une image, prête pour Discord. Elle suit les filtres choisis.')), h('button', { class: 'btn primary', onclick: sheet }, icon('share', 18), 'Créer l’image')),
      fresh && h('p', { class: 'note', role: 'status' }, 'Relecture des anciennes parties en cours, d’autres records vont apparaître.'),
      h('section', { class: 'form' }, h('h2', {}, 'Anecdotes'), facts.length ? h('ul', { class: 'clst-facts' }, facts.map((x) => h('li', {}, h('div', { class: 'clst-faces' }, x.people.map((m) => face(m, 36))), h('div', { class: 'grow' }, h('h3', {}, x.title), h('p', {}, x.text)), shareBtn(`Partager : ${x.title}`, () => shareAnecdote(x))))) : h('p', {}, 'Rien d’assez net pour l’instant. Elles arrivent après quelques parties ensemble : sous un certain nombre de tours et d’attaques, on préfère se taire.')),
      wall('Records du clan', all.filter((x) => !x.shame)), wall('Mur de la honte', all.filter((x) => x.shame)),
      h('p', { class: 'note' }, 'Les records de combat existent depuis le 28 décembre 2026. À égalité, le premier à l’avoir fait garde le record. « Revoir » ouvre le replay au bon tour, si tu as joué la partie.'),
    ].filter((x): x is HTMLElement => !!x);
  }

  // ---------- Peuples et cartes ----------
  function folks(r: Report) {
    const bar = (n: number, max: number) => h('i', { class: 'clst-bar', 'aria-hidden': 'true' }, h('i', { style: { width: (100 * n) / max + '%' } })), few = (list: HTMLElement[]) => (list.length > 8 ? [h('ul', { class: 'clst-rank' }, list.slice(0, 8)), h('details', { class: 'advanced' }, h('summary', {}, icon('right', 16), `Les ${list.length - 8} autres`), h('ul', { class: 'clst-rank' }, list.slice(8)))] : [h('ul', { class: 'clst-rank' }, list)]);
    const crowd = (l: number[]) => l.map(name).join(', '), wins = (n: number) => plural(n, 'victoire');
    return [
      h('section', { class: 'form' }, h('h2', {}, 'Le peuple de chacun'), r.folks.length ? h('ul', { class: 'clst-loves' }, r.scores.filter((x) => x.games).map((x) => h('li', {}, h('div', { class: 'row' }, person(x.m, 30)), x.folks.length ? h('div', { class: 'clst-love' }, folkArt(x.folks[0].k, 54), h('div', {}, h('strong', {}, FACTIONS[x.folks[0].k].name), h('small', {}, `${plural(x.folks[0].games, 'partie')}, ${wins(x.folks[0].wins)}`))) : h('p', { class: 'note' }, 'Toujours sans peuple.'),
        x.folks.length > 1 && h('small', {}, 'Puis ' + x.folks.slice(1, 3).map((f) => `${FACTIONS[f.k].name} (${f.games})`).join(', '))))) : h('p', { class: 'note' }, 'Aucune de ces parties ne s’est jouée avec des peuples.')),
      h('div', { class: 'clst-duo' },
        r.folks.length > 0 && h('section', { class: 'form' }, h('h2', {}, 'Les peuples les plus joués'), few(r.folks.map((f) => h('li', {}, folkArt(f.k, 38), h('div', { class: 'grow' }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, FACTIONS[f.k].name), h('b', {}, num(f.games))), bar(f.games, r.folks[0].games), h('small', {}, `${wins(f.wins)} (${pct(f.wins, f.games)})`)))))),
        h('section', { class: 'form' }, h('h2', {}, 'Les cartes les plus jouées'), few(r.maps.map((m) => h('li', {}, h('div', { class: 'grow' }, h('div', { class: 'row' }, h('strong', { class: 'grow' }, mapName(m.k)), h('b', {}, num(m.games))), bar(m.games, r.maps[0].games), h('small', {}, m.best.length ? `Maître des lieux : ${crowd(m.best)} (${wins(m.bestWins)})` : 'Aucun membre n’y a encore gagné'))))))),
    ];
  }

  const show = () => { tints = assignColors(data.members.map((m) => m.color)).map((c) => COLORS[c].hex); root.replaceChildren(head, body); draw(); };
  show();
  // Les anciennes parties sont relues par petits paquets : la page se complète d'elle-même.
  for (let k = 0; data.more && k < 15 && root.isConnected; k++) { try { data = await load(); } catch { return; } if (root.isConnected && !document.querySelector('.veil, .cine')) draw(); }
}
