import { ALL } from './maps/all';
import type { CardType, Credit, Decoy, FactionDef, FactionId, GameEvent, GameMode, GameState, Lure, MapDef, Orders, Patch, PlayerState, SeenEvent, Settings, Stuck, View } from './types';
export * from './types';

/** Dans la page du jeu, une carte n'y est qu'après `needMap` (src/client/cartes.ts). */
export const MAPS: Record<string, MapDef> = ALL;
/** Cartes proposées à la création. La première Bretagne reste dans MAPS pour relire les anciennes parties. */
export const OFFERED = ['bretagne2', 'japon', 'taiwan', 'tremac', 'gues', 'cloitre', 'miniworld', 'kelt', 'france', 'royaume', 'paris', 'australie', 'loire'];
/** Parmi elles, les cartes à monuments, rangées à part sous le nom « Simon's map ». */
export const SIMON = ['france', 'royaume', 'paris', 'australie', 'loire'];
export const isMap = (id: unknown): id is string => typeof id === 'string' && OFFERED.includes(id);
export const GAME_MODES: GameMode[] = ['conquete', 'collines', 'mission'];
export const isMode = (m: unknown): m is GameMode => GAME_MODES.includes(m as GameMode);
export const NEUTRAL = -1, UNKNOWN = -2;
export const CARD_TYPES: CardType[] = ['renfort', 'echange', 'bombe', 'eclaireur', 'rempart', 'leurre', 'pacte', 'quitte', 'placement', 'assurance', 'embuscade', 'patate', 'retard', 'tresor', 'colons', 'appel'];

/** Règles par défaut de war.app : 0,6 / 0,7, sans hasard, arrondi au plus proche. Sans garde obligatoire (option de war.app). */
export const DEFAULTS: Settings = {
  mode: 'collines', fog: 'normal', mapId: 'bretagne2',
  attack: 0.6, defense: 0.7, baseIncome: 5, startArmies: 5, order: 'aleatoire', guard: false,
  piecesPerCard: 4, reinforceValue: 5,
  chest: { renfort: 1, echange: 1, bombe: 1, eclaireur: 1, rempart: 1, leurre: 1, pacte: 1, quitte: 1, placement: 1, assurance: 1, embuscade: 1, patate: 1, retard: 1, tresor: 1, colons: 1, appel: 1 },
  factions: false, hillIncome: -2, creep: false,
};
export const CREEP_ARMIES = 4;
/** Un creep pour douze territoires environ. */
export const CREEP_SHARE = 0.08;

/** Peuples expérimentaux. Les valeurs sont calibrées par playtests IA (tools/balance.ts). */
export const FACTIONS: Record<FactionId, FactionDef> = {
  aucun: { name: 'Sans peuple', desc: 'Règles de base.' },
  voile: { name: 'Le Voile', desc: 'Tes adversaires voient « ? » à la place de tes effectifs.', hidden: true },
  horde: { name: 'La Horde', desc: 'Les armées qui prennent un territoire peuvent réattaquer une fois dans le même tour.', twice: true },
  bastion: { name: 'Le Bastion', desc: 'Tes défenseurs tuent 0,8 attaquant au lieu de 0,7.', defense: 0.8 },
  moisson: { name: 'La Moisson', desc: '+1 armée par tour.', income: 1 },
  traque: { name: 'La Traque', desc: 'Chaque attaquant tue 1 neutre ou creep au lieu de 0,6, mais seulement 0,5 défenseur d’un joueur.', lore: 'Ils lisent la moindre piste et prennent toute bête au piège. Face à une armée en rang, leurs lames courtes ne suffisent plus.', wild: 1, attack: 0.5 },
  corbeaux: { name: 'Les Corbeaux', desc: '+1 armée au tour suivant pour chaque combat entre deux autres joueurs, 2 au maximum.', lore: 'Ils ne déclarent jamais la guerre. Ils se contentent de souffler le bon mot à l’oreille de deux rois.', feast: 2 },
  regicides: { name: 'Les Régicides', desc: 'Chaque attaquant tue 0,7 défenseur du joueur qui a le plus de territoires, et tu sais toujours qui c’est. Aucun bonus si c’est toi.', lore: 'Ils ont juré qu’aucune couronne ne passerait l’hiver. La leur non plus.', regicide: 0.7 },
  ermites: { name: 'Les Ermites', desc: '+3 armées par tour tant que tu as moins de 10 territoires.', lore: 'Une lanterne, une grotte, trois disciples fanatiques. Il ne leur en faut pas plus.', small: { under: 10, income: 3 } },
  changelins: { name: 'Les Changelins', desc: 'Les autres voient tes territoires comme des neutres, jusqu’à ta première attaque contre un joueur ou une colline. La liste des joueurs ment aussi sur ton peuple.', lore: 'On les a pris pour des paysans, des pierres, des enfants. Personne n’a compté les berceaux.', disguise: true },
  phenix: { name: 'Le Phénix', desc: 'Une fois par partie, si tu perds tout, tu renais avec 20 armées sur un territoire neutre au hasard, ou chez le joueur en tête s’il n’y a plus de neutre.', lore: 'Leurs bannières sont cousues de cendres. Les brûler, c’est les recoudre.', rebirth: 20 },
  berserkers: { name: 'Les Berserkers', desc: 'Chaque attaquant tue 0,7 défenseur au lieu de 0,6. En échange, tes territoires qui viennent d’attaquer ou d’être pris ne défendent qu’à 0,5 jusqu’à la fin du tour.', lore: 'Le bouclier, c’est pour ceux qui comptent rentrer.', attack: 0.7, berserk: 0.5 },
  volatils: { name: 'Les Volatils', desc: 'Quand on te prend un territoire, il explose et tue 1 armée sur chaque territoire voisin tenu par un adversaire. Tes défenseurs ne tuent que 0,4 attaquant.', lore: 'Leurs caves sont pleines de poudre et leurs mèches sont très courtes. Leur patience aussi.', blast: 1, defense: 0.4 },
  hydre: { name: 'L’Hydre', desc: 'Quand on te prend un territoire, ton territoire voisin le moins défendu gagne 1 armée. En échange, −1 armée par tour.', lore: 'Coupez une tête. Allez-y. Elles n’attendent que ça.', regrow: 1, heads: 1, income: -1 },
  maudits: { name: 'Les Maudits', desc: 'Chaque territoire qu’on te prend coûte 1 renfort à son conquérant au tour suivant. Tes défenseurs ne tuent que 0,4 attaquant.', lore: 'Leurs morts ne quittent pas la maison. Ils attendent les nouveaux locataires.', curse: 1, defense: 0.4 },
  parasites: { name: 'Les Parasites', desc: 'Tu touches la moitié du plus gros bonus de zone d’un joueur voisin, sans rien lui enlever. En échange, −1 armée par tour.', lore: 'Ils n’ont jamais semé un champ. Ils connaissent très bien la date des récoltes.', leech: 0.5, income: -1 },
  marchands: { name: 'Les Marchands', desc: 'Un coffre toutes les 3 zones complétées, chaque zone comptant une seule fois. Tes défenseurs ne tuent que 0,6 attaquant.', lore: 'Tout s’achète, même les remparts. Surtout les remparts, d’ailleurs, ils les ont vendus.', guild: 3, defense: 0.6 },
  fangeux: { name: 'Les Fangeux', desc: 'Une zone adverse qui touche un de tes territoires ne rapporte plus rien à son propriétaire. En échange, −1 armée par tour.', lore: 'Là où ils campent, les puits tournent et les récoltes pourrissent. Ils trouvent ça très joli.', mire: true, income: -1 },
  rancuniers: { name: 'Les Rancuniers', desc: '+1 armée au tour suivant pour 2 territoires qu’on te prend.', lore: 'Ils tiennent un registre. Il est très long, très bien classé, et ton nom y figure déjà.', grudge: 0.5 },
  moines: { name: 'Les Moines', desc: '+2 armées par tour si tu n’as attaqué aucun joueur au tour précédent.', lore: 'Ils prient pour la paix. Ils comptent aussi les lances, au cas où la paix tarderait.', peace: 2 },
  pillards: { name: 'Les Pillards', desc: 'Tu voles 1 renfort à chaque joueur à qui tu as pris un territoire au tour précédent.', lore: 'Ils laissent toujours la porte ouverte en partant. Il n’y a plus rien à garder derrière.', plunder: 1 },
  ogres: { name: 'Les Ogres', desc: '+1 armée au tour suivant pour 10 armées ennemies que tu tues en combat.', lore: 'Le champ de bataille est leur seule cuisine, et ils ne laissent jamais de restes.', gore: 10 },
  gnomes: { name: 'Les Gnomes', desc: 'Une carte Renfort tous les 3 fragments au lieu de 4.', lore: 'Avec trois vis et une ficelle, ils réparent tout. La quatrième vis, ils la revendent.', shards: 3 },
  druides: { name: 'Les Druides', desc: '+1 armée par tour pour 10 territoires neutres voisins des tiens.', lore: 'La forêt ne leur appartient pas. C’est l’inverse, et elle est jalouse.', grove: 10 },
  gobelins: { name: 'Les Gobelins', desc: 'À chaque combat, ton attaque est tirée au hasard entre 0,5 et 0,9.', lore: 'Leur plan de bataille tient en deux mots, et le second est « peut-être ».', dice: [0.5, 0.9] },
  elfes: { name: 'Les Elfes', desc: 'Tes mouvements passent toujours avant ceux des autres.', lore: 'La flèche est partie avant l’insulte. Ils trouvent cela plus poli.', first: true },
  trolls: { name: 'Les Trolls', desc: 'Un territoire qui repousse une attaque récupère un tiers de ses pertes.', lore: 'Coupez-leur un bras, ils le ramassent. Demain il aura repris, en plus laid.', mend: 1 / 3 },
  araignees: { name: 'Les Araignées', desc: 'Les armées qui te prennent un territoire y restent bloquées au tour suivant.', lore: 'Entrez donc. Tout le monde entre. C’est la suite qui prend du temps.', web: true },
  paladins: { name: 'Les Paladins', desc: 'Tes défenseurs tuent 0,9 attaquant dans tes zones complètes, 0,6 ailleurs.', lore: 'Sur une terre sacrée, ils ne reculent jamais. Sur les autres, ils discutent.', oath: 0.9, defense: 0.6 },
  spectres: { name: 'Les Spectres', desc: 'Tu vois pour toujours les territoires que tu as possédés.', lore: 'On ne chasse pas un ancien propriétaire. On apprend à dîner avec lui.', haunt: true },
  assassins: { name: 'Les Assassins', desc: 'Chaque tour, 1 armée meurt dans le territoire ennemi voisin le mieux gardé.', lore: 'Plus il y a de gardes à la porte, moins on regarde la fenêtre.', stab: 1 },
  pestiferes: { name: 'Les Pestiférés', desc: 'Chaque tour, 1 armée meurt dans tout territoire ennemi voisin de 10 armées ou plus.', lore: 'Ils ne visent personne. Ils toussent, et les grandes armées font le reste.', plague: 10 },
  espions: { name: 'Les Espions', desc: 'Tu vois tout ce que voit le joueur qui a le plus de territoires.', lore: 'Ils connaissent le plan du roi avant le roi. Ils y ont corrigé deux fautes.', spy: true },
  illusionnistes: { name: 'Les Illusionnistes', desc: 'Les autres voient chacun de tes effectifs gonflé de 0 à 4 armées, au hasard.', lore: 'Mille lances brillent à l’horizon. Comptez bien, il y a surtout des miroirs.', bluff: 4 },
  champion: { name: 'Le Champion', desc: 'Chaque attaquant parti de ton territoire le mieux garni tue 0,8 défenseur. Les autres n’en tuent que 0,5.', lore: 'Un seul héros, une armée de porteurs. Personne ne chante les porteurs.', champion: 0.8, attack: 0.5 },
  duellistes: { name: 'Les Duellistes', desc: 'Chaque attaquant tue 0,8 défenseur d’un joueur qui a plus d’armées que toi, et tu sais toujours qui c’est. Sinon, 0,5.', lore: 'Gagner à dix contre un ne les intéresse pas. À un contre dix, ils enlèvent leur veste.', duel: 0.8, attack: 0.5 },
  elfesnoirs: { name: 'Les Elfes noirs', desc: 'Toute attaque de 12 armées ou plus contre toi en perd 3 avant même le combat.', lore: 'La forêt a des épines, et les épines ont du poison. Plus la troupe est grande, plus il y a de volontaires.', thorn: 3, thicket: 12 },
  geants: { name: 'Les Géants de givre', desc: 'Toute attaque de moins de 4 armées contre toi échoue.', lore: 'Trois hommes ont tenté leur chance. Ils font de très jolies statues.', wall: 4 },
  vautours: { name: 'Les Vautours', desc: 'À la fin de chaque tour, un territoire adverse laissé vide à ta frontière te rejoint.', lore: 'Ils n’attaquent pas. Ils attendent que tu sortes acheter du pain.', scavenge: 1 },
  fees: { name: 'Les Fées', desc: '+3 armées par tour tant que tient ta Reine : ton territoire le mieux gardé à la fin du premier tour, visible de tous.', lore: 'Tout le monde sait où dort la Reine. C’est bien pour cela que personne d’autre ne dort.', queen: 3 },
  precheurs: { name: 'Les Prêcheurs', desc: 'À la fin de chaque tour, un neutre sans coffre qui touche 4 de tes territoires te rejoint.', lore: 'Ils frappent à la porte avec le sourire. À la troisième visite, on signe.', convert: 4, flock: 1 },
  squelettes: { name: 'Les Squelettes', desc: 'À chaque fin de tour, tes territoires vides gagnent 1 armée et ceux qui en ont plus de 1 en perdent 1.', lore: 'Un os se relève, un autre se couche. Le cimetière tient ses comptes.', tend: 1 },
  pandas: { name: 'Les Pandas', desc: 'Chaque attaquant tue 0,7 défenseur au lieu de 0,6, mais tes mouvements passent après ceux des autres.', lore: 'Ils arrivent toujours en dernier, la bouche pleine. Le combat les avait attendus.', last: true, attack: 0.7 },
  pelerins: { name: 'Les Pèlerins', desc: '+1 armée par tour pour 5 zones où tu tiens au moins un territoire.', lore: 'Ils ne possèdent rien nulle part. Ils ont simplement laissé des chaussures partout.', pilgrim: 1 / 5 },
};
/** Peuples proposés aux joueurs. Les autres peuples de FACTIONS ne servent qu'aux simulations. */
export const PLAYABLE: FactionId[] = ['voile', 'horde', 'bastion', 'moisson', 'traque', 'corbeaux', 'regicides', 'ermites', 'changelins', 'phenix',
  'berserkers', 'volatils', 'hydre', 'maudits', 'parasites', 'marchands', 'fangeux',
  'rancuniers', 'moines', 'pillards', 'ogres', 'gnomes', 'druides', 'gobelins', 'elfes', 'trolls', 'araignees', 'paladins', 'spectres', 'assassins', 'pestiferes',
  'espions', 'illusionnistes', 'champion', 'duellistes', 'elfesnoirs', 'geants', 'vautours', 'fees', 'precheurs', 'squelettes', 'pandas', 'pelerins'];
/** Peuples tirés au sort pour une partie. Sans vrai brouillard, un joueur absent de la carte se trahirait : pas de déguisement. Sans aucun brouillard, voir plus loin ne sert à rien. */
export const offered = (cfg: Settings) => PLAYABLE.filter((f) => (!FACTIONS[f].disguise || cfg.fog === 'normal') && (!(FACTIONS[f].haunt || FACTIONS[f].spy) || cfg.fog !== 'aucun'));
export const OFFER_SIZE = 3;
export const RAMPART_DEFENSE = 1;
/** Leurre : armées imaginaires montrées aux autres, et nombre de tours où ils les voient en donnant leurs ordres. */
export const LURE_ARMIES = 10, LURE_TURNS = 3;
/** Pacte du diable : armées reçues tout de suite, dette, et part de la dette reprise à chaque tour. */
export const PACT_ARMIES = 10, PACT_DEBT = 12, PACT_DUE = 3;
/** Placement : renforts mis de côté, renforts rendus, et au bout de combien de tours. */
export const SAVE_COST = 6, SAVE_BACK = 10, SAVE_TURNS = 3;
/** Assurance : prix, et renforts rendus au tour suivant pour chaque territoire perdu. */
export const COVER_COST = 2, COVER_BACK = 2;
/** Patate chaude : renforts perdus à chaque tour par celui qui la tient. */
export const POTATO_COST = 2;
/** Bombe à retardement : nombre de tours où tout le monde la voit venir. */
export const FUSE_TURNS = 3;
/** Coffres d'une Chasse au trésor. */
export const HUNT_CHESTS = 3;
/** Appel aux armes : nombre de territoires vides qui reçoivent une armée, au plus. */
export const CALL_MAX = 8;
/** Les territoires vides de `p` qu'un Appel aux armes remplit : ceux du front d'abord. */
export function called(map: MapDef, owner: number[], armies: (number | null)[], p: number): number[] {
  const list = owner.flatMap((o, t) => (o === p && armies[t] === 0 ? [t] : [])), front = (t: number) => map.territories[t].adj.some((a) => owner[a] !== p);
  return [...list.filter(front), ...list.filter((t) => !front(t))].slice(0, CALL_MAX);
}
/** Renforts qu'une carte ajoute ou coûte le tour où on la joue. */
export const cardArmies = (cfg: Settings, type?: CardType) => (type === 'renfort' ? cfg.reinforceValue : type === 'pacte' ? PACT_ARMIES : type === 'placement' ? -SAVE_COST : type === 'assurance' ? -COVER_COST : 0);

export function nextRandom(s: { rng: number }): number {
  s.rng = (s.rng + 0x6d2b79f5) | 0;
  let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle<T>(a: T[], s: { rng: number }): T[] {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(nextRandom(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const mapOf = (s: { settings: Settings }) => MAPS[s.settings.mapId];
/** Arrondi « Straight Round » : au plus proche, 0,5 vers le haut (tolérant aux erreurs de virgule). */
export const round = (v: number) => Math.floor(v + 0.5 + 1e-9);

/** Distances (en territoires) entre toutes les régions d'une carte. */
const distCache = new WeakMap<MapDef, Uint8Array[]>();
export function distances(map: MapDef): Uint8Array[] {
  let d = distCache.get(map);
  if (!d) distCache.set(map, d = map.territories.map((_, s) => {
    const r = new Uint8Array(map.territories.length).fill(99), q = [s]; r[s] = 0;
    for (let i = 0; i < q.length; i++) for (const v of map.territories[q[i]].adj) if (r[v] === 99) { r[v] = r[q[i]] + 1; q.push(v); }
    return r;
  }));
  return d;
}

export const DEALT = 4;
/**
 * Distribution automatique : quatre territoires par joueur, au hasard, aussi loin que possible des adversaires
 * pour laisser le temps de grignoter les neutres. Parmi plusieurs tirages, on garde le plus équitable.
 */
export function deal(map: MapDef, count: number, s: { rng: number }, hillsMatter = true): number[][] {
  const D = distances(map), T = map.territories, n = T.length, all = T.map((_, t) => t).filter((t) => !T[t].hill && !T[t].site);
  let best: number[][] = [], bs = Infinity;
  for (let k = 0; k < 40; k++) {
    const hands: number[][] = Array.from({ length: count }, () => []), taken: [number, number][] = [];
    for (let i = 0; i < DEALT; i++) for (let j = 0; j < count; j++) {
      const p = i % 2 ? count - 1 - j : j; let pick = -1, ps = -1;
      for (let a = 0; a < 7; a++) { // un tirage un peu éloigné des autres vaut mieux, sans devenir prévisible
        const t = all[Math.floor(nextRandom(s) * all.length)];
        if (taken.some(([u]) => u === t) || hands[p].some((u) => T[u].region === T[t].region)) continue;
        const d = Math.min(5, ...taken.filter(([, q]) => q !== p).map(([u]) => D[t][u])); if (d > ps) { ps = d; pick = t; }
      }
      if (pick < 0) pick = all.find((t) => !taken.some(([u]) => u === t))!;
      hands[p].push(pick); taken.push([pick, p]);
    }
    // Équité : espace libre autour de chacun (régions neutres atteintes en premier) et accès aux collines.
    const room = hands.map(() => 0), hill = hands.map(() => 0);
    for (let t = 0; t < n; t++) { const d = hands.map((h) => Math.min(...h.map((u) => D[t][u]))), m = Math.min(...d), w = d.filter((x) => x === m).length; d.forEach((x, p) => { if (x === m) room[p] += 1 / (w * (1 + m)); }); }
    if (hillsMatter) hands.forEach((h, p) => { for (const c of map.hills) hill[p] += 1 / (1 + Math.min(...h.map((u) => D[c][u]))); });
    const gap = (v: number[]) => { const a = v.reduce((x, y) => x + y, 0) / count; return a ? (Math.max(...v) - Math.min(...v)) / a : 0; };
    let near = 0; for (const [t, p] of taken) for (const [u, q] of taken) if (p < q && D[t][u] < 3) near += 3 - D[t][u];
    const score = gap(room) + gap(hill) * 0.6 + near * 0.4;
    if (score < bs) { bs = score; best = hands; }
  }
  return best;
}

/** Avec l'option « peuples » : `factions` impose ceux de chacun (simulations), sinon chaque joueur en reçoit trois au choix. */
export function createGame(count: number, seed: number, opts: Partial<Settings> = {}, factions?: FactionId[], slots?: number[]): GameState {
  const settings: Settings = { ...DEFAULTS, ...opts, chest: { ...DEFAULTS.chest, ...opts.chest } };
  const map = MAPS[settings.mapId];
  if (count < 2 || count > 5) throw new Error('Nombre de joueurs non pris en charge');
  const s: GameState = {
    settings, turn: 1, rng: seed | 0,
    owner: map.territories.map(() => NEUTRAL), armies: map.territories.map((t) => t.neutral),
    players: Array.from({ length: count }, (_, i) => ({ alive: true, faction: settings.factions ? factions?.[i] ?? 'aucun' : 'aucun', cards: [], pieces: 0 })),
    cycle: [], scouting: [], winner: null,
  };
  const starts = map.starts?.[count] ?? deal(map, count, s, settings.mode === 'collines');
  const order = slots ?? shuffle(starts.map((_, i) => i), s);
  order.forEach((slot, p) => starts[slot].forEach((t) => { s.owner[t] = p; s.armies[t] = settings.startArmies; }));
  s.cycle = shuffle(s.players.map((_, i) => i), s);
  if (settings.creep) { s.creeps = placeCreeps(map, starts, s); for (const t of s.creeps) s.armies[t] = CREEP_ARMIES; for (const p of s.players) p.chests = s.creeps; }
  if (settings.mode === 'mission') dealMissions(map, order.map((slot) => starts[slot]), s).forEach((m, p) => { s.players[p].mission = m; });
  // Tirages indépendants : deux joueurs peuvent recevoir les mêmes peuples.
  if (settings.factions && !factions) for (const p of s.players) p.offer = shuffle(offered(settings), s).slice(0, OFFER_SIZE);
  return s;
}
/** Territoires à tenir par joueur en mode Mission. */
export const MISSION_SIZE = 4;
/**
 * Tire la mission de chacun : des territoires éparpillés, dans des zones différentes, hors des départs et des creeps, jamais communs à deux joueurs.
 * Parmi plusieurs tirages, on garde celui où les missions sont les plus proches en difficulté.
 */
function dealMissions(map: MapDef, homes: number[][], s: { rng: number; creeps?: number[] }): number[][] {
  const D = distances(map), T = map.territories, starts = new Set(homes.flat()), span = Math.max(...D.map((r) => Math.max(...r)));
  const pool = T.map((_, t) => t).filter((t) => !starts.has(t) && !s.creeps?.includes(t)), to = (h: number[], t: number) => Math.min(...h.map((u) => D[t][u]));
  // Aller loin coûte, et plus encore quand un adversaire est mieux placé.
  const effort = (p: number, m: number[]) => m.reduce((a, t) => { const d = to(homes[p], t); return a + d + Math.max(0, d - Math.min(...homes.filter((_, q) => q !== p).map((h) => to(h, t)))) * 0.5; }, 0);
  let best: number[][] = [], bs = Infinity;
  for (let k = 0; k < 60; k++) {
    const used = new Set<number>(), out: number[][] = [];
    for (const home of homes) {
      const m: number[] = [];
      // L'écart voulu baisse seulement si la carte est trop petite pour le tenir.
      for (let gap = Math.max(2, Math.round(span * 0.35)), miss = 0; m.length < MISSION_SIZE; miss++) {
        if (miss > 60 && gap > 0) { gap--; miss = 0; }
        const t = pool[Math.floor(nextRandom(s) * pool.length)];
        if (used.has(t) || (gap > 0 && (to(home, t) < 2 || m.some((u) => D[t][u] < gap || T[u].region === T[t].region)))) continue;
        m.push(t); used.add(t);
      }
      out.push(m.sort((a, b) => a - b));
    }
    const e = out.map((m, p) => effort(p, m)), score = Math.max(...e) - Math.min(...e);
    if (score < bs) { bs = score; best = out; }
  }
  return best;
}
/** Ceux qui tiennent toute leur mission, le mieux placé d'abord : à égalité au même tour, le plus de territoires, puis d'armées, puis l'ordre de passage. */
function missionWinner(s: GameState, order: number[]): number {
  const size = (p: number) => { let land = 0, arm = 0; s.owner.forEach((o, t) => { if (o === p) { land++; arm += s.armies[t]; } }); return land * 1e6 + arm; };
  return order.filter((p) => s.players[p].alive && s.players[p].mission?.every((t) => s.owner[t] === p)).sort((a, b) => size(b) - size(a))[0] ?? -1;
}
/** Ce joueur doit-il encore choisir son peuple ? */
export const mustChoose = (s: GameState, p: number) => s.turn === 1 && s.winner === null && !!s.players[p]?.alive && !!s.players[p].offer && s.players[p].faction === 'aucun';
/** Choix du peuple, définitif, au premier tour et parmi ceux proposés. Faux si le choix est refusé. */
export function chooseFaction(s: GameState, p: number, f: unknown): boolean {
  if (!mustChoose(s, p) || !s.players[p].offer!.includes(f as FactionId)) return false;
  s.players[p].faction = f as FactionId; return true;
}
/** Pendant le premier tour, personne ne connaît le peuple des autres. */
const hushed = (s: GameState) => s.turn === 1 && s.winner === null && s.players.some((p) => p.offer);
/** Place les creeps : jamais sur une colline, un monument ni au contact d'un départ, espacés, et répartis pour que chaque joueur en ait autant à portée. */
function placeCreeps(map: MapDef, starts: number[][], s: { rng: number }): number[] {
  const D = distances(map), n = map.territories.length, want = Math.max(starts.length, Math.round(n * CREEP_SHARE)), near = starts.map(() => 0), out: number[] = [];
  const from = (t: number) => starts.map((h) => Math.min(...h.map((u) => D[t][u])));
  const pool = shuffle(map.territories.map((_, t) => t).filter((t) => !map.territories[t].hill && !map.territories[t].site && Math.min(...from(t)) >= 2), s);
  while (out.length < want && pool.length) {
    let best = -1, bs = -Infinity;
    for (const t of pool.slice(0, 40)) {
      const d = from(t), m = Math.min(...d), gap = Math.min(4, ...out.map((u) => D[t][u]));
      const share = near.map((v, p) => v + (d[p] === m ? 1 / (m * d.filter((x) => x === m).length) : 0)), score = gap - 2 * (Math.max(...share) - Math.min(...share));
      if (score > bs) { bs = score; best = t; }
    }
    const d = from(best), m = Math.min(...d), k = d.filter((x) => x === m).length; d.forEach((x, p) => { if (x === m) near[p] += 1 / (m * k); });
    out.push(best); pool.splice(pool.indexOf(best), 1); pool.push(...pool.splice(0, 40));
  }
  return out.sort((a, b) => a - b);
}

const holds = (s: GameState, r: number, p: number) => mapOf(s).regions[r].members.every((t) => s.owner[t] === p);
/** Le bonus de la zone `r` est-il cassé pour `p` par un peuple qui la borde ? */
function spoiled(s: GameState, r: number, p: number): boolean {
  if (!s.players.some((pl, q) => q !== p && FACTIONS[pl.faction].mire)) return false;
  const map = mapOf(s); return map.regions[r].members.some((t) => map.territories[t].adj.some((a) => { const o = s.owner[a]; return o >= 0 && o !== p && !!FACTIONS[s.players[o].faction].mire; }));
}
/** Le plus gros bonus de zone touché par un voisin de `p`. Un voisin déguisé n'est pas compté : le renfort le trahirait. */
function richestNeighbour(s: GameState, p: number): number {
  const map = mapOf(s), near = new Set<number>();
  s.owner.forEach((o, t) => { if (o === p) for (const a of map.territories[t].adj) if (s.owner[a] >= 0 && s.owner[a] !== p) near.add(s.owner[a]); });
  let best = 0; map.regions.forEach((R, r) => { const o = s.owner[R.members[0]]; if (R.value > best && near.has(o) && !disguised(s, o) && holds(s, r, o) && !spoiled(s, r, o)) best = R.value; });
  return best;
}
/** Neutres voisins de `p`. Un joueur déguisé compte comme un neutre : le renfort le trahirait. */
function wildNeighbours(s: GameState, p: number): number {
  const T = mapOf(s).territories; return s.owner.reduce((k, o, t) => k + +((o === NEUTRAL || (o !== p && disguised(s, o))) && T[t].adj.some((a) => s.owner[a] === p)), 0);
}
/** Territoires d'une carte qui portent un monument. */
const siteCache = new WeakMap<MapDef, number[]>();
export function sitesOf(map: MapDef): number[] {
  let l = siteCache.get(map); if (!l) siteCache.set(map, l = map.territories.flatMap((x, t) => (x.site ? [t] : []))); return l;
}
/** Défense d'une région, forteresse comprise, quand `rate` est celle de son occupant. */
export const walled = (map: MapDef, t: number, rate: number) => Math.max(rate, map.territories[t].site?.defense ?? 0);
/** Fragments nécessaires pour une carte Renfort. */
export const shardsOf = (cfg: Settings, faction: FactionId) => FACTIONS[faction].shards ?? cfg.piecesPerCard;
/** Renforts d'un joueur avant ce que le diable lui reprend. */
function grossIncome(s: GameState, p: number): number {
  const { faction, gains = 0, owed = 0, potato = 0, credit } = s.players[p], f = FACTIONS[faction];
  let v = s.settings.baseIncome + (f.income ?? 0) - owed + Math.floor(gains * (f.perGain ?? 0)) + Math.min(f.feast ?? 0, gains);
  v += Math.floor(gains * (f.grudge ?? 0)) + gains * (f.plunder ?? 0);
  v -= potato * POTATO_COST; for (const c of credit ?? []) if (c.turn === s.turn) v += c.n;
  if (f.peace && !gains) v += f.peace;
  if (f.gore) v += Math.floor(gains / f.gore);
  if (f.grove) v += Math.floor(wildNeighbours(s, p) / f.grove);
  if (f.queen && s.owner[s.players[p].queen ?? -1] === p) v += f.queen;
  if (f.pilgrim) v += Math.floor(mapOf(s).regions.reduce((k, R) => k + +R.members.some((t) => s.owner[t] === p), 0) * f.pilgrim + 1e-9);
  if (f.small && s.owner.reduce((a, o) => a + +(o === p), 0) < f.small.under) v += f.small.income;
  if (!f.noZones) mapOf(s).regions.forEach((R, r) => { if (holds(s, r, p) && !spoiled(s, r, p)) v += R.value; });
  if (f.leech) v += round(richestNeighbour(s, p) * f.leech);
  if (s.settings.mode === 'collines') for (const t of mapOf(s).hills) if (s.owner[t] === p) v += s.settings.hillIncome ?? DEFAULTS.hillIncome;
  for (const t of sitesOf(mapOf(s))) if (s.owner[t] === p) v += mapOf(s).territories[t].site!.income ?? 0;
  return Math.max(0, v);
}
/** Ce que le diable reprend ce tour-ci : jamais plus que les renforts du tour. Le reste demeure dû, la dette ne s'efface pas. */
export const dueOf = (s: GameState, p: number) => (s.players[p].debt ? Math.min(PACT_DUE, s.players[p].debt!, grossIncome(s, p)) : 0);
export const incomeOf = (s: GameState, p: number) => grossIncome(s, p) - dueOf(s, p);

/** Armées qui doivent rester sur place. */
export const guardOf = (s: { settings: Settings }, faction: FactionId = 'aucun') => (s.settings.guard || FACTIONS[faction].guard ? 1 : 0);

/** Un peuple volant peut-il aller de `from` à `to` en ne survolant que ses régions ? */
export function flightPath(map: MapDef, owner: number[], p: number, from: number, to: number): boolean {
  if (owner[from] !== p || owner[to] !== p) return false;
  const seen = new Uint8Array(owner.length), q = [from]; seen[from] = 1;
  while (q.length) for (const a of map.territories[q.pop()!].adj) if (owner[a] === p && !seen[a]) { if (a === to) return true; seen[a] = 1; q.push(a); }
  return false;
}

/** Facteur d'attaque d'un peuple contre une région tenue par `owner` : les neutres peuvent avoir le leur. Pour une attaque au hasard, c'est le pire tirage : on prévoit ce qui est sûr. `crown` : joueurs contre qui son bonus compte. `strong` : l'attaque part de sa région la mieux garnie. */
export const attackRate = (cfg: Settings, faction: FactionId, owner: number, crown?: number[], strong = false) => { const f = FACTIONS[faction]; return (owner === NEUTRAL ? f.wild : crown?.includes(owner) ? f.regicide ?? f.duel : undefined) ?? (strong ? f.champion : undefined) ?? f.dice?.[0] ?? f.attack ?? cfg.attack; };
/** Les joueurs qui ont le plus de territoires. Un joueur déguisé n'y figure pas : le bonus des Régicides le trahirait. */
function leaders(s: GameState): number[] {
  const n = s.players.map(() => 0); for (const o of s.owner) if (o >= 0) n[o]++;
  s.players.forEach((_, p) => { if (disguised(s, p)) n[p] = 0; });
  const m = Math.max(...n); return m ? n.flatMap((x, p) => (x === m ? [p] : [])) : [];
}
/** Cibles du bonus des Régicides pour `p` : personne s'il est lui-même en tête, même à égalité. */
const crownFor = (lead: number[], p: number) => (lead.includes(p) ? [] : lead);
/** Cibles du bonus des Duellistes pour `p` : les joueurs qui ont plus d'armées que lui. Un joueur déguisé n'y figure pas. */
function bigger(s: GameState, p: number): number[] {
  const n = s.players.map(() => 0); s.owner.forEach((o, t) => { if (o >= 0) n[o] += s.armies[t]; });
  return n.flatMap((x, q) => (x > n[p] && !disguised(s, q) ? [q] : []));
}
/** Facteur de défense des neutres face à un peuple. */
export const wildDefenseRate = (cfg: Settings, faction: FactionId) => FACTIONS[faction].wildDefense ?? cfg.defense;

/** Issue d'un combat, sans hasard. */
export function fight(n: number, d: number, attack: number, defense: number, guard = false): { lostA: number; lostD: number; captured: boolean } {
  let lostD = Math.min(d, round(n * attack)), lostA = Math.min(n, round(d * defense));
  const captured = lostD === d && lostA < n;
  if (guard && lostD === d && lostA === n) lostD = Math.max(0, d - 1); // destruction mutuelle : un défenseur survit
  return { lostA, lostD, captured };
}

/** Un tirage au dixième entre deux valeurs comprises. */
const roll = (s: { rng: number }, [lo, hi]: [number, number]) => (Math.round(lo * 10) + Math.floor(nextRandom(s) * (Math.round((hi - lo) * 10) + 1))) / 10;
/** Les pertes d'une région qui tient bon, si son peuple en récupère une part. */
export const mended = <T extends { lostD: number; captured: boolean }>(r: T, foe: FactionDef | null): T => (foe?.mend && !r.captured ? { ...r, lostD: r.lostD - Math.floor(r.lostD * foe.mend + 1e-9) } : r);

/** Combat contre une région de `foe` (null : neutre), avec les pouvoirs de défense qui changent les pertes. */
export function clash(n: number, d: number, attack: number, defense: number, guard: boolean, foe: FactionDef | null): { lostA: number; lostD: number; captured: boolean } {
  const pricked = foe?.thorn && n >= (foe.thicket ?? 0) ? Math.min(n, foe.thorn) : 0, r = fight(n - pricked, d, attack, defense, guard); r.lostA += pricked;
  if (foe?.wall && n < foe.wall) { r.lostD = 0; r.captured = false; }
  return mended(r, foe);
}

/** Ce joueur passe-t-il encore pour un neutre ? */
export const disguised = (s: GameState, p: number) => p >= 0 && !!FACTIONS[s.players[p].faction].disguise && !s.players[p].bare && s.players[p].alive && s.winner === null;
/** L'apparence d'une région touchée par un déguisement, ou null si elle montre la vérité. */
function shamOf(s: GameState, t: number): Decoy | null {
  const o = s.owner[t]; if (o >= 0 && disguised(s, o)) return { n: s.decoy?.[t]?.n ?? mapOf(s).territories[t].neutral, who: [o] };
  return s.decoy?.[t] ?? null;
}
/** Ce joueur se laisse-t-il tromper par les déguisements ? Les éliminés voient tout, comme pour le brouillard. */
const fooled = (s: GameState, p: number, who: number[]) => s.winner === null && !!s.players[p]?.alive && !who.includes(p);

/** Ajoute à `v` ce qu'un joueur voit par lui-même. */
function look(s: GameState, p: number, v: boolean[]) {
  const T = mapOf(s).territories;
  s.owner.forEach((o, t) => { if (o === p) { v[t] = true; for (const a of T[t].adj) v[a] = true; } });
  for (const t of s.players[p].been ?? []) v[t] = true;
  for (const t of sitesOf(mapOf(s))) { const far = T[t].site!.sight; if (far && s.owner[t] === p) distances(mapOf(s))[t].forEach((d, a) => { if (d <= far) v[a] = true; }); }
  // Longue-vue : un territoire plus loin que la vue normale.
  if (s.scouting.includes(p)) v.slice().forEach((seen, t) => { if (seen) for (const a of T[t].adj) v[a] = true; });
}
export function visibleSet(s: GameState, p: number): boolean[] {
  const all = s.settings.fog === 'aucun' || s.winner !== null || !s.players[p]?.alive;
  const n = s.owner.length, v = new Array<boolean>(n).fill(all);
  if (all) return v;
  look(s, p, v);
  if (FACTIONS[s.players[p].faction].spy) { const top = leaders(s); if (top.length === 1 && top[0] !== p) { const w = new Array<boolean>(n).fill(false); look(s, top[0], w); w.forEach((x, t) => { if (x) v[t] = true; }); } }
  for (const q of s.players) if (q.queen !== undefined && q.queen >= 0) v[q.queen] = true;
  return v;
}
/** Projection d'un état pour un joueur : [propriétaires, armées]. */
function project(s: GameState, p: number, vis: boolean[], hush = false): [number[], (number | null)[]] {
  const map = mapOf(s), light = s.settings.fog === 'leger';
  const owner = s.owner.map((o, t) => (vis[t] || light || (s.settings.mode === 'collines' && map.territories[t].hill) ? o : UNKNOWN));
  const armies = s.armies.map((a, t) => (vis[t] && (hush || !masked(s, s.owner[t], p)) ? a + (hush ? 0 : swollen(s, t, p)) : null));
  if (!hush && (s.decoy || s.players.some((_, i) => disguised(s, i)))) for (let t = 0; t < owner.length; t++) {
    if (owner[t] === UNKNOWN) continue;
    const sham = shamOf(s, t); if (!sham || !fooled(s, p, sham.who)) continue;
    owner[t] = NEUTRAL; if (vis[t]) armies[t] = sham.n;
  }
  return [owner, armies];
}
/** Armées imaginaires que `p` croit voir en plus dans la région `t` : Leurre ou Embuscade, puis mensonge des Illusionnistes. Le même mensonge pour tous les autres, et pour tout le tour. */
function swollen(s: GameState, t: number, p: number): number {
  const o = s.owner[t], l = s.lures?.find((x) => x.t === t), card = l && o === l.p && fooled(s, p, [o]);
  if (card && l.zero) return -s.armies[t];
  return (card ? l.n : 0) + bluffed(s, t, p);
}
function bluffed(s: GameState, t: number, p: number): number {
  const o = s.owner[t]; if (o < 0 || o === p || s.winner !== null || !s.players[p]?.alive) return 0;
  const { veil, faction } = s.players[o], most = FACTIONS[faction].bluff; if (!most || veil === undefined) return 0;
  return Math.floor(nextRandom({ rng: (veil + t * 7919) | 0 }) * (most + 1));
}
/** Les effectifs de `who` sont-ils cachés à `p` ? */
const masked = (s: GameState, who: number, p: number) => who >= 0 && who !== p && s.winner === null && s.players[p]?.alive && !!FACTIONS[s.players[who].faction].hidden;

/** Les coffres sur la carte d'un joueur. L'emplacement se voit à travers le brouillard, mais une prise ne s'apprend qu'en voyant la région (sa couleur suffit en brouillard léger). */
function knownChests(s: GameState, p: number, vis: boolean[]): number[] {
  const left = s.creeps ?? [];
  return (s.players[p]?.chests ?? left).filter((t) => left.includes(t) || !(vis[t] || s.settings.fog === 'leger') || (p !== s.owner[t] && disguised(s, s.owner[t]) && fooled(s, p, [])));
}
/** Chacun raye les coffres dont il voit la disparition. Appelé dès que la vue a pu changer, car une région vue puis reperdue reste connue. */
function noteChests(s: GameState) {
  if (s.creeps) s.players.forEach((pl, p) => { if (pl.chests && pl.chests.length > s.creeps!.length) pl.chests = knownChests(s, p, visibleSet(s, p)); });
}
/** Numéro propre à chaque joueur : un compteur commun dirait combien de cartes les autres ont gagnées. */
const cardId = (pl: PlayerState) => pl.cards.reduce((a, c) => Math.max(a, c.id), 0) + 1;

function brokenFor(s: GameState, p: number) { const b = mapOf(s).regions.flatMap((_, r) => (holds(s, r, p) && spoiled(s, r, p) ? [r] : [])); return b.length ? { broken: b } : {}; }
export function viewFor(s: GameState, p: number): View {
  const vis = visibleSet(s, p), hush = hushed(s), [owner, armies] = project(s, p, vis, hush);
  const me = s.players[p];
  return {
    settings: s.settings, turn: s.turn, me: p, owner, armies,
    players: s.players.map(({ alive, faction, out, guise, reborn, queen, potato }, i) => (hush && i !== p ? { alive, faction: 'aucun', out, hush } : { alive, faction: disguised(s, i) && fooled(s, p, [i]) ? guise ?? 'aucun' : faction, out, ...(reborn ? { reborn } : {}), ...(queen !== undefined ? { queen } : {}), ...(potato ? { potato } : {}) })),
    ...(mustChoose(s, p) ? { offer: me.offer } : {}),
    cards: me?.cards ?? [], pieces: me?.pieces ?? 0, income: me?.alive ? incomeOf(s, p) : 0,
    ...(me?.zones ? { zones: me.zones.length } : {}), ...(me?.owed ? { owed: me.owed } : {}), ...(me?.been ? { been: me.been } : {}), ...(s.stuck?.some((x) => s.owner[x.t] === p) ? { stuck: s.stuck.filter((x) => s.owner[x.t] === p) } : {}), ...brokenFor(s, p),
    ...(me?.gains !== undefined ? { gains: me.gains } : {}), ...(me?.debt ? { debt: me.debt, due: dueOf(s, p) } : {}), ...(s.lures?.some((x) => x.p === p) ? { lures: s.lures.filter((x) => x.p === p) } : {}), ...(me?.credit ? { credit: me.credit } : {}), ...(s.fuses ? { fuses: s.fuses } : {}), ...(disguised(s, p) ? { disguised: true as const } : {}), ...(me && FACTIONS[me.faction].duel ? { crown: bigger(s, p) } : me && FACTIONS[me.faction].regicide ? { crown: crownFor(leaders(s), p) } : {}),
    creeps: knownChests(s, p, vis),
    ...(me?.mission ? { mission: me.mission } : {}),
    ...(me?.mission && s.winner !== null ? { missions: s.players.map((x) => x.mission ?? []) } : {}),
    winner: s.winner, winBy: s.winBy,
  };
}

/** Nettoie des ordres reçus : tout ce qui est illégal est retiré, jamais corrigé en faveur du joueur. */
export function sanitize(s: GameState, p: number, raw: unknown): Orders {
  const map = mapOf(s), n = map.territories.length, me = s.players[p], out: Orders = { cards: [], deploy: [], moves: [] };
  if (!me?.alive || typeof raw !== 'object' || !raw) return out;
  const o = raw as Partial<Orders>, list = (x: unknown): any[] => (Array.isArray(x) ? x.slice(0, 1200).filter((e) => e && typeof e === 'object') : []);
  const T = (t: unknown): t is number => Number.isInteger(t) && (t as number) >= 0 && (t as number) < n;
  const N = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0 && (v as number) < 1e6;
  const mine = (t: number) => s.owner[t] === p;
  let budget = incomeOf(s, p);
  const used = new Set<number>();
  const priced = (c: any) => cardArmies(s.settings, me.cards.find((k) => k.id === c.id)?.type) < 0, asked = list(o.cards);
  // Les cartes qui coûtent des renforts passent en dernier : les autres ont pu en donner.
  for (const c of [...asked.filter((c) => !priced(c)), ...asked.filter(priced)]) {
    const card = me.cards.find((k) => k.id === c.id);
    if (!card || used.has(card.id)) continue;
    if (card.type === 'bombe' && !(T(c.target) && !mine(c.target) && map.territories[c.target].adj.some(mine))) continue;
    if ((card.type === 'rempart' || card.type === 'leurre' || card.type === 'embuscade') && !(T(c.target) && mine(c.target))) continue;
    if (card.type === 'echange' && !(T(c.target) && T(c.target2) && c.target !== c.target2 && mine(c.target) && mine(c.target2))) continue;
    if (card.type === 'retard' && !(T(c.target) && !s.fuses?.some((x) => x.t === c.target))) continue;
    // Colons : un pari sur un territoire dont on ne sait rien. Un coffre annoncerait un neutre.
    if (card.type === 'colons') {
      if (!T(c.target) || s.settings.fog !== 'normal' || (s.settings.mode === 'collines' && map.territories[c.target].hill)) continue;
      const vis = visibleSet(s, p); if (vis[c.target] || knownChests(s, p, vis).includes(c.target)) continue;
    }
    if ((card.type === 'retard' || card.type === 'colons') && out.cards.some((k) => k.target === c.target && me.cards.find((x) => x.id === k.id)!.type === card.type)) continue;
    const change = cardArmies(s.settings, card.type); if (budget + change < 0) continue;
    used.add(card.id); budget += change;
    out.cards.push({ id: card.id, ...(c.target !== undefined && T(c.target) ? { target: c.target } : {}), ...(card.type === 'echange' ? { target2: c.target2 } : {}) });
  }
  for (const d of list(o.deploy)) {
    if (!T(d.t) || !N(d.n) || !mine(d.t) || d.n > budget) continue;
    budget -= d.n; out.deploy.push({ t: d.t, n: d.n });
  }
  const seen = new Set<number>(), reach = new Set<number>(), { twice, flying } = FACTIONS[me.faction];
  for (const m of list(o.moves)) {
    if (!T(m.from) || !T(m.to) || !N(m.n) || seen.has(m.from * n + m.to)) continue;
    if (!map.territories[m.from].adj.includes(m.to) && !(flying && m.from !== m.to && flightPath(map, s.owner, p, m.from, m.to))) continue;
    if (!mine(m.from) && !(twice && reach.has(m.from))) continue;
    seen.add(m.from * n + m.to); reach.add(m.to); out.moves.push({ from: m.from, to: m.to, n: m.n });
  }
  return out;
}

export interface Resolution { state: GameState; /** Événements vus par chaque joueur, avec les changements de carte visibles. */ seen: SeenEvent[][]; all: GameEvent[]; /** Les mêmes, avec les vrais changements de carte : pour le replay d'une partie finie, jamais avant. */ full: SeenEvent[] }

/** Résout un tour. `watch: false` saute la construction des journaux (simulations). */
export function resolveTurn(prev: GameState, ordersIn: (Orders | null)[], watch = true): Resolution {
  const s: GameState = structuredCloneFast(prev), map = mapOf(s), P = s.players.length, cfg = s.settings;
  const seen: SeenEvent[][] = s.players.map(() => []), all: GameEvent[] = [], full: SeenEvent[] = [];
  const orders = ordersIn.map((o, p) => (o && s.players[p].alive ? o : { cards: [], deploy: [], moves: [] }));
  const random = cfg.order === 'aleatoire';
  const order = (random ? shuffle(s.players.map((_, p) => p), s) : s.cycle).filter((p) => s.players[p].alive);
  if (!random && s.turn % 2 === 0) order.reverse();
  const captured = new Set<number>(), gains = s.players.map(() => 0), owed = s.players.map(() => 0), fights: [number, number][] = [], left = new Set<number>(), struck = new Set<number>();
  const rampart = new Set<number>(), lost = s.players.map(() => 0), looted = s.players.map(() => new Set<number>()), kills = s.players.map(() => 0);
  let caught: Stuck[] = []; const fallen: number[] = [];
  s.players.forEach((pl, p) => { if (FACTIONS[pl.faction].haunt) { const been = new Set(pl.been); s.owner.forEach((o, t) => { if (o === p) been.add(t); }); pl.been = [...been]; } });
  // Réserves par territoire : [n'ont pas bougé, ont conquis une fois (Horde), ne bougent plus]
  let fresh: number[] = [], again = map.territories.map(() => 0);

  let vis = s.players.map((_, p) => visibleSet(s, p));
  let proj = watch ? s.players.map((_, p) => project(s, p, vis[p], hushed(s))) : [];
  const real: [number[], number[]] = [s.owner.slice(), s.armies.slice()];
  // Le diable se sert avant tout le reste, comme `incomeOf` l'a annoncé.
  s.players.forEach((pl, p) => { if (!pl.debt) return; pl.debt -= dueOf(s, p); if (!pl.debt) delete pl.debt; });
  const lead = s.crown ?? leaders(s); delete s.crown;
  const marks = s.players.map((pl, p) => { const m = FACTIONS[pl.faction].duel ? pl.marks ?? bigger(s, p) : crownFor(lead, p); delete pl.marks; return m; });
  const ambush = (t: number) => !!s.lures?.some((l) => l.t === t && l.zero);
  /** Enregistre un événement pour chaque joueur autorisé à le voir. `sham` : la région touchée ne montrait pas la vérité, et ce que les joueurs trompés croient y voir détruit. `fake` : armées imaginaires d'un Leurre qui arrive, à montrer comme des renforts. */
  const emit = (e: GameEvent, where: number[], who: 'tous' | 'acteur' | 'vue' = 'vue', sham?: Decoy | null, fake = 0) => {
    const empty = e.k === 'deploy' && !e.n; // un Leurre sans aucun renfort : il ne se passe rien pour ceux qui savent
    if (!empty) all.push(e);
    if (!watch) return;
    const truth: Patch[] = [];
    s.owner.forEach((o, t) => { if (o !== real[0][t] || s.armies[t] !== real[1][t]) truth.push([t, real[0][t] = o, real[1][t] = s.armies[t]]); });
    if (!empty) full.push({ ...e, patch: truth });
    const vis2 = s.players.map((_, p) => visibleSet(s, p));
    for (let p = 0; p < P; p++) {
      const np = project(s, p, vis2[p]), patch: Patch[] = [];
      np[0].forEach((o, t) => { if (o !== proj[p][0][t] || np[1][t] !== proj[p][1][t]) patch.push([t, o, np[1][t]]); });
      const actor = 'p' in e && e.p === p, see = (t: number) => vis[p][t] || vis2[p][t];
      const secret = 'p' in e && !actor && disguised(s, e.p) && fooled(s, p, []);
      const taken = fake > 0 && fooled(s, p, ['p' in e ? e.p : -1]);
      // Rien de ce qui entre dans une Embuscade ne se voit.
      const dark = !actor && (e.k === 'deploy' ? ambush(e.t) : e.k === 'move' && e.result === 'transfert' && ambush(e.to)) && fooled(s, p, []);
      let show = who === 'tous' || actor || (who === 'vue' && !secret && where.some(see)), ev = e;
      if ((empty && !taken) || dark) show = false;
      if (taken && ev.k === 'deploy') ev = { ...ev, n: ev.n! + fake };
      // Ce qui touche une région vue se voit en entier, même si l'autre bout est dans le brouillard. Cette autre région, elle, reste cachée sur la carte.
      if (show && !actor) {
        const hide = masked(s, e.p, p);
        if (ev.k === 'move') {
          const hideD = ev.def >= 0 && masked(s, ev.def, p);
          ev = { ...ev, n: hide ? null : ev.n, lostA: hide ? null : ev.lostA, lostD: hideD ? null : ev.lostD };
        } else if (ev.k === 'deploy' && hide) ev = { ...ev, n: null };
        else if (ev.k === 'coffre') ev = { ...ev, type: null };
        else if (ev.k === 'effet' && who === 'tous' && ev.t !== undefined && !see(ev.t)) ev = { ...ev, t: undefined };
        else if (ev.k === 'renait') ev = { ...ev, t: see(ev.t!) ? ev.t : undefined };
      } else if (show && ev.k === 'move' && ev.def >= 0 && masked(s, ev.def, p)) ev = { ...ev, lostD: null };
      if (show && sham && fooled(s, p, sham.who)) { if (ev.k === 'move') ev = { ...ev, def: NEUTRAL, lostD: sham.n }; else if (ev.k === 'card') ev = { ...ev, n: sham.n }; }
      if (show) seen[p].push({ ...ev, patch } as SeenEvent);
      else if (patch.length) seen[p].push({ k: 'vue', p: -1, patch });
      proj[p] = np;
    }
    vis = vis2;
  };

  /** Première attaque contre un joueur ou une colline : le déguisement tombe, pour tout le monde. */
  const unmask = (p: number) => {
    if (!disguised(s, p)) return;
    for (const [t, d] of Object.entries(s.decoy ?? {})) if (s.owner[+t] === p || d.who.every((x) => x === p)) delete s.decoy![+t];
    s.players[p].bare = true; emit({ k: 'demasque', p }, [], 'tous'); noteChests(s);
  };
  /** Après une perte de `hurt` défenseurs apparents sur `t`, causée par `p`. À appeler avant de changer l'état. */
  const keepUp = (p: number, t: number, hurt: number, captured: boolean, sham = shamOf(s, t)) => {
    if (disguised(s, p)) (s.decoy ??= {})[t] = { n: sham?.n ?? s.armies[t], who: captured ? [p] : [...(sham?.who ?? []), p] };
    else if (captured) delete s.decoy?.[t];
    else if (sham) (s.decoy ??= {})[t] = { ...sham, n: sham.n - hurt };
  };

  /** Effectif d'une région tel que `p` le voit. Un pouvoir qui choisit sa cible sur l'effectif doit s'y fier, sinon il trahirait un leurre. */
  const looks = (t: number, p: number) => s.armies[t] + swollen(s, t, p);
  const dropLure = (t: number): Lure | undefined => { const l = s.lures?.find((x) => x.t === t); if (l) s.lures = s.lures!.filter((x) => x !== l); return l; };
  /** Tue `n` armées hors combat ; s'il n'y en a pas assez de vraies, les imaginaires tombent. */
  const cull = (t: number, n: number) => {
    const k = Math.min(n, s.armies[t]), l = s.lures?.find((x) => x.t === t); s.armies[t] -= k;
    if (l && !l.zero) { l.n -= n - k; if (l.n <= 0) dropLure(t); }
  };

  /** Le piège se découvre : on attaque la région, ou ses armées en sortent. */
  const spring = (t: number) => { if (ambush(t)) { const l = dropLure(t)!; emit({ k: 'embuscade', p: l.p, t }, [t]); } };
  /** Un butin de coffre : une carte en main, sauf la Patate chaude, qui se déclenche aussitôt. */
  const receive = (p: number, type: CardType, hill?: number) => {
    const pl = s.players[p];
    if (type === 'patate') { pl.potato = (pl.potato ?? 0) + 1; return () => emit({ k: 'patate', p }, [], 'tous'); }
    pl.cards.push({ id: cardId(pl), type, from: 'coffre', turn: s.turn + 1, ...(hill !== undefined ? { hill } : {}) }); return () => {};
  };

  // 1. Cartes instantanées
  s.scouting = [];
  if (s.creeps) for (const pl of s.players) pl.chests ??= s.creeps; // partie commencée avant les coffres visibles de tous
  const scoutNext: number[] = [], lures: Lure[] = [], times = s.players.map(() => 1), covers = s.players.map(() => 0); const hunts: number[] = [];
  const promise = (p: number, c: Credit) => (s.players[p].credit = [...(s.players[p].credit ?? []), c]);
  const play = (p: number, type: CardType, f: (c: { target?: number; target2?: number }) => void) => {
    for (const c of orders[p].cards) {
      const i = s.players[p].cards.findIndex((k) => k.id === c.id);
      if (i < 0 || s.players[p].cards[i].type !== type) continue;
      s.players[p].cards.splice(i, 1); f(c);
    }
  };
  for (const p of order) {
    play(p, 'renfort', () => emit({ k: 'card', p, type: 'renfort' }, [], 'acteur'));
    play(p, 'eclaireur', () => { scoutNext.push(p); emit({ k: 'card', p, type: 'eclaireur' }, [], 'acteur'); });
    play(p, 'rempart', (c) => { rampart.add(c.target!); emit({ k: 'card', p, type: 'rempart', t: c.target }, [c.target!]); });
    // Chacun de ses territoires vides à cet instant : les armées servent dès ce tour, comme des renforts.
    play(p, 'appel', () => { const list = called(map, s.owner, s.armies, p); for (const t of list) s.armies[t]++; emit({ k: 'card', p, type: 'appel' }, list.filter((t) => !ambush(t))); });
    play(p, 'embuscade', (c) => { const t = c.target!; dropLure(t); (s.lures ??= []).push({ p, t, n: 0, until: s.turn + 999, zero: true }); emit({ k: 'card', p, type: 'embuscade', t }, [], 'acteur'); });
    play(p, 'retard', (c) => { if (!s.fuses?.some((x) => x.t === c.target)) (s.fuses ??= []).push({ t: c.target!, until: s.turn + FUSE_TURNS }); emit({ k: 'card', p, type: 'retard', t: c.target }, [], 'tous'); });
    play(p, 'placement', () => { promise(p, { turn: s.turn + SAVE_TURNS, n: SAVE_BACK, from: 'placement' }); emit({ k: 'card', p, type: 'placement' }, [], 'acteur'); });
    play(p, 'assurance', () => { covers[p]++; emit({ k: 'card', p, type: 'assurance' }, [], 'acteur'); });
    play(p, 'tresor', () => { hunts.push(p); emit({ k: 'card', p, type: 'tresor' }, [], 'acteur'); });
    play(p, 'colons', (c) => {
      const t = c.target!, won = s.owner[t] === NEUTRAL;
      if (won) { s.owner[t] = p; delete s.decoy?.[t]; if (FACTIONS[s.players[p].faction].haunt && !s.players[p].been!.includes(t)) s.players[p].been!.push(t); } else times[p] = 0;
      emit({ k: 'card', p, type: 'colons', t, won }, [t], won ? 'vue' : 'acteur'); noteChests(s);
    });
    play(p, 'quitte', () => { const won = nextRandom(s) < 0.5; times[p] *= won ? 2 : 0; emit({ k: 'card', p, type: 'quitte', won }, [], 'acteur'); });
    play(p, 'pacte', () => { s.players[p].debt = (s.players[p].debt ?? 0) + PACT_DEBT; emit({ k: 'card', p, type: 'pacte' }, [], 'acteur'); });
    play(p, 'leurre', (c) => { lures.push({ p, t: c.target!, n: LURE_ARMIES, until: s.turn + LURE_TURNS }); emit({ k: 'card', p, type: 'leurre', t: c.target }, [], 'acteur'); });
  }
  // 2. Déploiements. Un Leurre arrive avec les renforts de sa région : pour les autres joueurs, rien ne l'en distingue.
  for (const p of order) {
    const setLure = (t: number) => {
      let fake = 0;
      for (const l of lures) if (l.t === t && l.p === p && l.n) { const old = dropLure(t); fake += l.n; (s.lures ??= []).push({ ...l, n: l.n + (old?.n ?? 0) }); l.n = 0; }
      return fake;
    };
    // Quitte ou double et Colons décident de tous les renforts du tour.
    if (times[p]) for (const d of orders[p].deploy) { const n = d.n * times[p]; s.armies[d.t] += n; emit({ k: 'deploy', p, t: d.t, n }, [d.t], 'vue', null, setLure(d.t)); }
    for (const l of lures) if (l.p === p && l.n) emit({ k: 'deploy', p, t: l.t, n: 0 }, [l.t], 'vue', null, setLure(l.t));
  }
  // 3. Bombes, 4. échanges
  for (const p of order) play(p, 'bombe', (c) => {
    const t = c.target!, n = Math.ceil(s.armies[t] / 2), def = s.owner[t]; if (def >= 0 && !disguised(s, def)) unmask(p); spring(t);
    const sham = shamOf(s, t), hurt = Math.ceil((sham?.n ?? 0) / 2); if (sham || disguised(s, p)) keepUp(p, t, hurt, false);
    // Une bombe divise ce que l'on voit : le mensonge est divisé comme le reste.
    const lure = s.lures?.find((x) => x.t === t), shown = s.armies[t] + (lure?.n ?? 0);
    s.armies[t] -= n; if (lure) lure.n = Math.floor(shown / 2) - s.armies[t];
    emit({ k: 'card', p, type: 'bombe', t, n }, [t], 'vue', sham ? { n: hurt, who: sham.who } : lure && { n: Math.ceil(shown / 2), who: [lure.p] });
  });
  for (const p of order) play(p, 'echange', (c) => { const a = c.target!, b = c.target2!; [s.armies[a], s.armies[b]] = [s.armies[b], s.armies[a]]; for (const l of s.lures ?? []) l.t = l.t === a ? b : l.t === b ? a : l.t; emit({ k: 'card', p, type: 'echange', t: a, t2: b }, [a, b]); });

  // 5. Mouvements : un ordre par joueur, puis l'ordre des joueurs s'inverse, etc.
  fresh = s.armies.slice(); for (const { t, n } of s.stuck ?? []) fresh[t] = Math.max(0, fresh[t] - n);
  const top = s.players.map((_, p) => s.owner.reduce((a, o, t) => (o === p ? Math.max(a, s.armies[t]) : a), 0)), strong = s.armies.map((a, t) => s.owner[t] >= 0 && a === top[s.owner[t]]);
  const pace = (p: number) => { const f = FACTIONS[s.players[p].faction]; return f.first ? 0 : f.last ? 2 : 1; };
  for (const team of [0, 1, 2].map((k) => order.filter((p) => pace(p) === k))) for (let i = 0, max = Math.max(0, ...team.map((p) => orders[p].moves.length)); i < max; i++) {
    const seq = i % 2 ? team.slice().reverse() : team;
    for (const p of seq) {
      const m = orders[p].moves[i];
      if (!m) continue;
      if (s.owner[m.from] !== p) { emit({ k: 'annule', p, from: m.from, to: m.to, why: 'perdu' }, [], 'acteur'); continue; }
      const power = FACTIONS[s.players[p].faction];
      // Un vol n'est qu'un transfert : il faut encore un chemin de régions à soi.
      if (power.flying && !map.territories[m.from].adj.includes(m.to) && !flightPath(map, s.owner, p, m.from, m.to)) { emit({ k: 'annule', p, from: m.from, to: m.to, why: 'perdu' }, [], 'acteur'); continue; }
      const n = Math.min(m.n, fresh[m.from] + again[m.from], s.armies[m.from] - guardOf(s, s.players[p].faction));
      if (n <= 0) { emit({ k: 'annule', p, from: m.from, to: m.to, why: 'vide' }, [], 'acteur'); continue; }
      const useAgain = Math.min(n, again[m.from]), useFresh = n - useAgain, def = s.owner[m.to];
      spring(m.from); if (def !== p) spring(m.to);
      left.add(m.from); again[m.from] -= useAgain; fresh[m.from] -= useFresh;
      if (def === p) {
        s.armies[m.from] -= n; s.armies[m.to] += n;
        emit({ k: 'move', p, from: m.from, to: m.to, n, result: 'transfert', def, lostA: 0, lostD: 0 }, [m.from, m.to]);
        continue;
      }
      // Une région déguisée se bat avec ses vraies armées, mais compte partout comme un neutre.
      const face = def >= 0 && disguised(s, def) ? NEUTRAL : def;
      if (face >= 0 || (cfg.mode === 'collines' && map.territories[m.to].hill)) unmask(p);
      if (face >= 0) fights.push([p, def]);
      const d = s.armies[m.to], sham = shamOf(s, m.to);
      const foe = face >= 0 ? FACTIONS[s.players[face].faction] : null;
      const rate = walled(map, m.to, rampart.has(m.to) ? RAMPART_DEFENSE : (struck.has(m.to) && foe?.berserk) || (!left.has(m.to) && foe?.steady) || (foe?.oath && holds(s, map.territories[m.to].region, face) && foe.oath) || (foe ? foe.defense ?? cfg.defense : wildDefenseRate(cfg, s.players[p].faction)));
      const att = power.dice ? roll(s, power.dice) : attackRate(cfg, s.players[p].faction, face, marks[p], strong[m.from]);
      const r = clash(n, d, att, rate, cfg.guard, foe), hurt = sham ? (r.captured ? sham.n : fight(n, sham.n, att, rate, cfg.guard).lostD) : 0;
      if (sham || disguised(s, p)) keepUp(p, m.to, hurt, r.captured);
      if (r.captured) {
        s.armies[m.from] -= n; s.owner[m.to] = p; s.armies[m.to] = n - r.lostA;
        fresh[m.to] = 0; again[m.to] = FACTIONS[s.players[p].faction].twice && !useAgain ? n - r.lostA : 0;
        rampart.delete(m.to); captured.add(p); gains[p]++;
        if (def >= 0) lost[def]++;
        if (def >= 0 && s.players[def].queen === m.to) { s.players[def].queen = -1; fallen.push(def); }
        if (power.haunt && !s.players[p].been!.includes(m.to)) s.players[p].been!.push(m.to);
        caught = caught.filter((x) => x.t !== m.to); if (foe?.web) caught.push({ t: m.to, n: n - r.lostA });
      } else {
        s.armies[m.from] -= r.lostA; s.armies[m.to] -= r.lostD;
        // Les pertes touchent d'abord les armées qui ont déjà bougé.
        const rest = s.armies[m.to];
        fresh[m.to] = Math.min(fresh[m.to], rest); again[m.to] = Math.min(again[m.to], rest - fresh[m.to]);
      }
      emit({ k: 'move', p, from: m.from, to: m.to, n, result: r.captured ? 'conquete' : 'echec', def, lostA: r.lostA, lostD: r.lostD }, [m.from, m.to], 'vue', sham && { n: hurt, who: sham.who });
      const trick = r.captured && dropLure(m.to); if (trick) emit({ k: 'leurre', p: trick.p, t: m.to, why: 'pris' }, [m.to]);
      if (r.captured && s.creeps?.includes(m.to)) {
        s.creeps = s.creeps.filter((t) => t !== m.to); const type = drawChest(s, p);
        const then = receive(p, type, m.to); emit({ k: 'coffre', p, hill: m.to, type }, [m.to]); then();
      }
      if (face >= 0) { kills[p] += r.lostD; kills[face] += r.lostA; }
      struck.add(m.from); if (r.captured) struck.add(m.to);
      // Prendre un territoire à un joueur lui refile les patates chaudes.
      if (r.captured && face >= 0 && s.players[p].potato) { s.players[face].potato = (s.players[face].potato ?? 0) + s.players[p].potato!; delete s.players[p].potato; emit({ k: 'patate', p: face, from: p }, [], 'tous'); }
      if (r.captured && foe) {
        const next = map.territories[m.to].adj, hurt = foe.blast ? next.filter((a) => s.owner[a] >= 0 && s.owner[a] !== def && !disguised(s, s.owner[a]) && looks(a, def) > 0) : [], kin = foe.regrow ? next.filter((a) => s.owner[a] === def).sort((a, b) => s.armies[a] - s.armies[b] || a - b).slice(0, foe.heads ?? 99) : [];
        if (hurt.length) {
          for (const a of hurt) { cull(a, foe.blast!); const rest = s.armies[a]; fresh[a] = Math.min(fresh[a], rest); again[a] = Math.min(again[a], rest - fresh[a]); }
          emit({ k: 'effet', p: def, type: 'explosion', t: m.to }, [m.to, ...hurt]);
        }
        if (kin.length) { for (const a of kin) s.armies[a] += foe.regrow!; emit({ k: 'effet', p: def, type: 'repousse', t: m.to }, [m.to, ...kin]); }
        owed[p] += foe.curse ?? 0; if (power.plunder && !looted[p].has(def)) { looted[p].add(def); owed[def] += power.plunder; }
      }
      for (const q of fallen.splice(0)) emit({ k: 'effet', p: q, type: 'reine', t: m.to }, [m.to], 'tous');
      if (r.captured) noteChests(s);
    }
  }

  // 6. Fin de tour
  s.players.forEach((pl, p) => { const f = FACTIONS[pl.faction]; if (f.perGain) pl.gains = gains[p]; if (f.feast) pl.gains = Math.min(f.feast, fights.filter((x) => !x.includes(p)).length);
    if (f.grudge) pl.gains = lost[p]; if (f.peace) pl.gains = fights.filter((x) => x[0] === p).length; if (f.plunder) pl.gains = looted[p].size; if (f.gore) pl.gains = kills[p]; pl.been?.sort((a, b) => a - b); });
  s.players.forEach((pl, p) => {
    const f = FACTIONS[pl.faction]; if (!pl.alive || (!f.stab && !f.plague)) return;
    const prey = s.owner.flatMap((o, t) => (o >= 0 && o !== p && looks(t, p) > 0 && !disguised(s, o) && map.territories[t].adj.some((a) => s.owner[a] === p) ? [t] : []));
    if (f.stab && prey.length) { const t = prey.reduce((a, b) => (looks(b, p) > looks(a, p) ? b : a)); cull(t, f.stab); emit({ k: 'effet', p, type: 'poignard', t }, [t]); }
    const sick = f.plague ? prey.filter((t) => looks(t, p) >= f.plague!) : []; for (const t of sick) cull(t, 1);
    if (sick.length) emit({ k: 'effet', p, type: 'peste', ...(sick.length === 1 ? { t: sick[0] } : {}) }, sick);
  });
  // Bombes à retardement : le territoire est rasé, à qui qu'il soit. Le dernier territoire d'un joueur ne perd que ses armées.
  for (const { t, until } of s.fuses ?? []) if (until <= s.turn) {
    const o = s.owner[t]; dropLure(t); delete s.decoy?.[t]; caught = caught.filter((x) => x.t !== t); s.armies[t] = 0;
    if (o >= 0 && s.owner.filter((x) => x === o).length > 1) { s.owner[t] = NEUTRAL; lost[o]++; }
    emit({ k: 'boum', p: -1, t }, [], 'tous');
  }
  if (s.fuses) { s.fuses = s.fuses.filter((x) => x.until > s.turn); if (!s.fuses.length) delete s.fuses; }
  for (const p of hunts) {
    const free = map.territories.flatMap((x, t) => (s.owner[t] === NEUTRAL && !x.hill && !s.creeps?.includes(t) && !s.decoy?.[t] && !s.fuses?.some((f) => f.t === t) ? [t] : []));
    const ts = shuffle(free, s).slice(0, HUNT_CHESTS).sort((a, b) => a - b); if (!ts.length) continue;
    for (const t of ts) s.armies[t] = Math.max(s.armies[t], CREEP_ARMIES);
    const add = (l: number[] = []) => [...new Set([...l, ...ts])].sort((a, b) => a - b);
    for (const pl of s.players) pl.chests = add(pl.chests); s.creeps = add(s.creeps); emit({ k: 'tresor', p, ts }, [], 'tous');
  }
  s.players.forEach((pl, p) => {
    if (covers[p] && lost[p]) promise(p, { turn: s.turn + 1, n: covers[p] * lost[p] * COVER_BACK, from: 'assurance' });
    if (pl.credit) { pl.credit = pl.credit.filter((c) => c.turn > s.turn); if (!pl.credit.length) delete pl.credit; }
  });
  // Territoires qui changent de camp tout seuls. Chaque joueur part de ce qu'il tenait avant : pas de réaction en chaîne dans le même tour.
  for (const p of order) {
    const f = FACTIONS[s.players[p].faction]; if (!f.scavenge && !f.convert) continue;
    const mine = (t: number) => map.territories[t].adj.reduce((k, a) => k + +(s.owner[a] === p), 0), wild = (t: number) => s.owner[t] === NEUTRAL || disguised(s, s.owner[t]);
    const some = (l: number[], max: number) => (l.length > max ? shuffle(l, s).slice(0, max).sort((a, b) => a - b) : l);
    const empty = some(f.scavenge ? s.owner.flatMap((o, t) => (o !== p && !wild(t) && s.armies[t] === 0 && mine(t) ? [t] : [])) : [], f.scavenge ?? 0), won = some(f.convert ? s.owner.flatMap((o, t) => (o !== p && wild(t) && !s.creeps?.includes(t) && mine(t) >= f.convert! ? [t] : [])) : [], f.flock ?? 99);
    for (const [type, list] of [['vautour', empty], ['conversion', won]] as const) if (list.length) {
      for (const t of list) { s.owner[t] = p; delete s.decoy?.[t]; caught = caught.filter((x) => x.t !== t); }
      emit({ k: 'effet', p, type, ...(list.length === 1 ? { t: list[0] } : {}) }, list); noteChests(s);
    }
  }
  s.players.forEach((pl, p) => {
    const goal = FACTIONS[pl.faction].tend; if (goal === undefined) return;
    const list = s.owner.flatMap((o, t) => (o === p && s.armies[t] !== goal ? [t] : [])); for (const t of list) s.armies[t] += s.armies[t] < goal ? 1 : -1;
    if (list.length) emit({ k: 'effet', p, type: 'squelette' }, list);
  });
  s.players.forEach((pl, p) => {
    if (!FACTIONS[pl.faction].queen) return;
    if (pl.queen === undefined) { const own = s.owner.flatMap((o, t) => (o === p ? [t] : [])); if (own.length) pl.queen = own.reduce((a, b) => (s.armies[b] > s.armies[a] ? b : a)); }
    else if (pl.queen >= 0 && s.owner[pl.queen] !== p) { const t = pl.queen; pl.queen = -1; emit({ k: 'effet', p, type: 'reine', t }, [t], 'tous'); }
  });
  s.players.forEach((pl, p) => { delete pl.owed; if (owed[p]) { pl.owed = owed[p]; emit({ k: 'maudit', p, n: owed[p] }, [], 'acteur'); } });
  s.players.forEach((pl, p) => {
    const every = FACTIONS[pl.faction].guild; if (!every || !pl.alive) return;
    const done = pl.zones ?? [], news = map.regions.flatMap((_, r) => (!done.includes(r) && holds(s, r, p) ? [r] : [])); pl.zones = [...done, ...news];
    for (let k = done.length + 1; k <= pl.zones.length; k++) if (k % every === 0) { const type = drawChest(s, p); const then = receive(p, type); emit({ k: 'coffre', p, hill: map.regions[pl.zones[k - 1]].members[0], type }, [], 'acteur'); then(); }
  });
  s.players.forEach((pl, p) => {
    const n = FACTIONS[pl.faction].rebirth; if (!n || pl.reborn || !pl.alive || s.owner.includes(p)) return;
    // Un neutre au hasard, ni colline ni coffre, à l'écart des autres joueurs si possible. En fin de partie il n'en reste souvent plus : c'est alors chez le joueur en tête.
    const free = map.territories.flatMap((x, t) => (s.owner[t] === NEUTRAL && !x.hill && !s.creeps?.includes(t) ? [t] : [])), calm = free.filter((t) => map.territories[t].adj.every((a) => s.owner[a] === NEUTRAL)), top = leaders(s), rich = map.territories.flatMap((x, t) => (top.includes(s.owner[t]) && !x.hill ? [t] : []));
    const pool = calm.length ? calm : free.length ? free : rich; if (!pool.length) return;
    const t = pool[Math.floor(nextRandom(s) * pool.length)]; pl.reborn = true; s.owner[t] = p; s.armies[t] = n; delete s.decoy?.[t]; caught = caught.filter((x) => x.t !== t); emit({ k: 'renait', p, t, n }, [t], 'tous');
  });
  // Leurres arrivés au bout, ou dont la région a changé de main sans combat.
  for (const l of s.lures ?? []) if (l.until <= s.turn || s.owner[l.t] !== l.p) { dropLure(l.t); if (s.owner[l.t] === l.p) emit({ k: 'leurre', p: l.p, t: l.t, why: 'fini' }, [l.t]); }
  if (!s.lures?.length) delete s.lures;
  if (caught.length) s.stuck = caught; else delete s.stuck;
  s.players.forEach((pl, p) => {
    if (pl.alive && !s.owner.includes(p)) { pl.alive = false; pl.out = s.turn; pl.cards = []; for (const [t, d] of Object.entries(s.decoy ?? {})) if (d.who.every((x) => x === p)) delete s.decoy![+t]; emit({ k: 'elimine', p }, [], 'tous'); }
  });
  // Le faux peuple lu par les autres : tiré une fois, quand les peuples sont révélés. Jamais les Fées : leur Reine manquerait sur la carte.
  for (const pl of s.players) if (FACTIONS[pl.faction].disguise && !pl.guise) { const l = PLAYABLE.filter((f) => !FACTIONS[f].disguise && !FACTIONS[f].queen); pl.guise = l[Math.floor(nextRandom(s) * l.length)]; }
  const alive = s.players.flatMap((pl, p) => (pl.alive ? [p] : []));
  const h = map.hills, king = s.owner[h[0]], done = cfg.mode === 'mission' ? missionWinner(s, order) : -1;
  if (cfg.mode === 'collines' && king >= 0 && h.every((t) => s.owner[t] === king)) { s.winner = king; s.winBy = 'collines'; }
  else if (done >= 0) { s.winner = done; s.winBy = 'mission'; }
  else if (alive.length === 1) { s.winner = alive[0]; s.winBy = 'elimination'; }
  if (s.winner === null) {
    for (const p of alive) if (captured.has(p)) {
      const pl = s.players[p]; pl.pieces++;
      const complete = pl.pieces >= shardsOf(cfg, pl.faction);
      if (complete) { pl.pieces = 0; pl.cards.push({ id: cardId(pl), type: 'renfort', from: 'fragments', turn: s.turn + 1 }); }
      emit({ k: 'fragment', p, complete }, [], 'acteur');
    }
    s.scouting = scoutNext.filter((p) => s.players[p].alive);
    noteChests(s);
    for (const p of alive) if (FACTIONS[s.players[p].faction].bluff) s.players[p].veil = Math.floor(nextRandom(s) * 2 ** 31);
    s.turn++;
  } else emit({ k: 'victoire', p: s.winner, by: s.winBy! }, [], 'tous');
  return { state: s, seen, all, full };
}

/** Butin imposé par joueur, uniquement pour mesurer chaque butin en simulation. */
export const chestOverride: { table: (CardType | null)[] | null } = { table: null };
function drawChest(s: GameState, p: number): CardType {
  // Une carte qui ne servirait à rien ne sort pas : la Longue-vue sans brouillard, les Colons quand les couleurs sont visibles, le Leurre et l'Embuscade quand les effectifs sont déjà cachés.
  const odds = (c: CardType) => ((c === 'eclaireur' && s.settings.fog === 'aucun') || (c === 'colons' && s.settings.fog !== 'normal') || ((c === 'leurre' || c === 'embuscade') && FACTIONS[s.players[p].faction].hidden) ? 0 : s.settings.chest[c] ?? DEFAULTS.chest[c]);
  let x = nextRandom(s) * CARD_TYPES.reduce((a, c) => a + odds(c), 0);
  const forced = chestOverride.table?.[p];
  if (forced) return forced;
  for (const c of CARD_TYPES) if ((x -= odds(c)) < 0) return c;
  return 'renfort';
}

function structuredCloneFast(s: GameState): GameState {
  return { ...s, owner: s.owner.slice(), armies: s.armies.slice(), scouting: s.scouting.slice(), ...(s.decoy ? { decoy: { ...s.decoy } } : {}), ...(s.lures ? { lures: s.lures.map((l) => ({ ...l })) } : {}), ...(s.fuses ? { fuses: s.fuses.slice() } : {}), players: s.players.map((p) => ({ ...p, cards: p.cards.slice() })) };
}
