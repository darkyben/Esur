/** `eclaireur` est la Longue-vue : l'ancien nom reste pour les parties déjà commencées. */
export type CardType = 'renfort' | 'echange' | 'bombe' | 'eclaireur' | 'rempart' | 'leurre' | 'pacte'
  | 'quitte' | 'placement' | 'assurance' | 'embuscade' | 'patate' | 'retard' | 'tresor' | 'colons' | 'appel';
export type FogMode = 'normal' | 'leger' | 'aucun';
export type GameMode = 'collines' | 'conquete' | 'mission';
export type WinBy = 'collines' | 'elimination' | 'mission' | 'abandon';
export type FactionId = 'aucun' | 'voile' | 'horde' | 'bastion' | 'moisson' | 'traque' | 'corbeaux' | 'regicides' | 'ermites' | 'changelins' | 'phenix'
  | 'berserkers' | 'volatils' | 'hydre' | 'maudits' | 'parasites' | 'marchands' | 'fangeux'
  | 'rancuniers' | 'moines' | 'pillards' | 'ogres' | 'gnomes' | 'druides' | 'gobelins' | 'elfes' | 'trolls' | 'araignees' | 'paladins' | 'spectres' | 'assassins' | 'pestiferes'
  | 'espions' | 'illusionnistes' | 'champion' | 'duellistes' | 'elfesnoirs' | 'geants' | 'vautours' | 'fees' | 'precheurs' | 'squelettes' | 'pandas' | 'pelerins';

/** Pouvoirs passifs d'un peuple. Aucun ne demande de choix pendant le tour. */
export interface FactionDef {
  name: string; desc: string;
  /** Une phrase d'ambiance, montrée au choix du peuple. */ lore?: string;
  /** Effectifs affichés « ? ». */ hidden?: boolean;
  /** Une conquête peut réattaquer une fois. */ twice?: boolean;
  attack?: number; defense?: number; income?: number;
  /** Attaque contre les neutres, creeps compris, à la place de `attack`. */ wild?: number;
  /** Défense que lui opposent les neutres. */ wildDefense?: number;
  /** Défense d'une région dont aucune armée n'est partie ce tour. */ steady?: number;
  /** Renforts par conquête du tour précédent. */ perGain?: number;
  /** Renforts par combat du tour précédent entre deux autres joueurs, avec ce maximum. */ feast?: number;
  /** Attaque contre le joueur qui a le plus de territoires, sauf si c'est lui. */ regicide?: number;
  /** Renforts en plus sous un certain nombre de territoires. */ small?: { under: number; income: number };
  /** Vu comme un neutre jusqu'à sa première attaque contre un joueur ou une colline. */ disguise?: boolean;
  /** Une fois par partie, revient avec ce nombre d'armées après avoir tout perdu. */ rebirth?: number;
  /** Défense, jusqu'à la fin du tour, des régions d'où il a attaqué et de celles qu'il vient de prendre. */ berserk?: number;
  /** Une région perdue tue ce nombre d'armées chez chaque joueur ennemi voisin. */ blast?: number;
  /** Une région perdue donne ce nombre d'armées à ses voisines encore à lui. */ regrow?: number; /** Au plus ce nombre de voisines, les moins défendues d'abord. */ heads?: number;
  /** Chaque région perdue coûte ce nombre de renforts à son conquérant, au tour suivant. */ curse?: number;
  /** Touche cette part du plus gros bonus de zone d'un joueur voisin. */ leech?: number;
  /** Un coffre toutes les N zones complétées. */ guild?: number;
  /** Casse les bonus des zones adverses qu'il borde. */ mire?: boolean;
  /** Renforts par région perdue au tour précédent. */ grudge?: number;
  /** Renforts en plus s'il n'a attaqué aucun joueur au tour précédent. */ peace?: number;
  /** Renforts volés, au tour suivant, à chaque joueur à qui il a pris au moins une région. */ plunder?: number;
  /** Un renfort pour ce nombre d'armées tuées à d'autres joueurs, en combat, au tour précédent. */ gore?: number;
  /** Fragments nécessaires pour une carte Renfort. */ shards?: number;
  /** Un renfort pour ce nombre de régions neutres à ses frontières. */ grove?: number;
  /** Attaque tirée au sort à chaque combat entre ces deux valeurs, par dixièmes. */ dice?: [number, number];
  /** Tous ses mouvements passent avant ceux des autres. */ first?: boolean;
  /** Une région qui repousse une attaque récupère cette part de ses pertes. */ mend?: number;
  /** Les armées qui lui prennent une région y restent bloquées au tour suivant. */ web?: boolean;
  /** Défense dans ses zones complètes. */ oath?: number;
  /** Voit pour toujours les régions qu'il a possédées. */ haunt?: boolean;
  /** Armées tuées à chaque tour dans la région ennemie voisine la mieux gardée. */ stab?: number;
  /** Chaque région ennemie voisine d'au moins ce nombre d'armées en perd une par tour. */ plague?: number;
  /** Voit aussi tout ce que voit le joueur qui a, seul, le plus de territoires. */ spy?: boolean;
  /** Les autres voient ses effectifs gonflés au hasard, au plus de ce nombre. */ bluff?: number;
  /** Attaque depuis sa région la mieux garnie, une fois les renforts posés. */ champion?: number;
  /** Attaque contre un joueur qui a plus d'armées que lui au début du tour. */ duel?: number;
  /** Armées que perd chaque attaque contre lui, avant le combat. */ thorn?: number; /** Seulement à partir de ce nombre d'attaquants. */ thicket?: number;
  /** Une attaque de moins d'armées que ce nombre échoue toujours. */ wall?: number;
  /** Des régions adverses laissées vides à sa frontière le rejoignent en fin de tour, au plus ce nombre, tirées au sort. */ scavenge?: number;
  /** Renforts en plus tant que tient sa Reine : sa région la mieux gardée à la fin du premier tour, visible de tous. */ queen?: number;
  /** Une région neutre, hors coffre, qui touche ce nombre de ses régions le rejoint en fin de tour. */ convert?: number; /** Au plus ce nombre par tour, tirées au sort. */ flock?: number;
  /** À chaque fin de tour, l'effectif de chacune de ses régions se rapproche de 1 de ce nombre. */ tend?: number;
  /** Tous ses mouvements passent après ceux des autres. */ last?: boolean;
  /** Renforts par zone où il tient au moins une région. */ pilgrim?: number;
  /** Ne touche pas les bonus de zone. */ noZones?: boolean;
  /** Ses transferts traversent ses propres régions. */ flying?: boolean;
  /** Une armée reste toujours sur place. */ guard?: boolean;
}

/** Un monument, posé sur un territoire. Son effet va à qui tient ce territoire, et sa place est connue de tous. */
export interface SiteDef {
  name: string;
  /** Le genre, pour l'affichage : il va avec l'effet du même rang ci-dessous. */
  kind: 'merveille' | 'forteresse' | 'vigie';
  /** Renforts par tour. */ income?: number;
  /** Défense de la région, neutres compris. Un pouvoir ou un Rempart qui fait mieux l'emporte. */ defense?: number;
  /** Voit les régions jusqu'à cette distance, 2 au moins. */ sight?: number;
  /** Défenseurs au début de la partie. */ neutral: number;
  /** Une ou deux phrases vraies, montrées sur la fiche. */ text: string;
  /** Dessin : contenu d'un SVG de 64 sur 64, le sol vers y = 60. */ pic: string;
}
export interface TerritoryDef { id: string; name: string; sci: string; region: number; x: number; y: number; r: number; d: string; adj: number[]; neutral: number; hill: boolean; site?: SiteDef }
export interface RegionDef { id: string; name: string; sci: string; value: number; members: number[]; x: number; y: number; d: string; /** Couleur de la zone (#rrggbb). Absente : attribuée automatiquement. */ color?: string }
export interface MapDef {
  id: string; name: string; bbox: number[]; territories: TerritoryDef[]; regions: RegionDef[]; hills: number[];
  /** Départs fixes, par nombre de joueurs. Absents : chaque joueur reçoit des territoires au hasard (voir `deal`). */
  starts?: Record<number, number[][]>;
  /** Liaisons par mer ou par pont, déjà comprises dans `adj`. */
  seaLinks: [number, number][];
  /** Ponts dessinés par-dessus l'eau, d'une rive à l'autre : x, y, x, y. Ils remplacent alors les pointillés des liaisons. */
  bridges?: number[][];
  /** Carte du monde : abscisses des deux bords, qui se rejoignent. Une liaison plus longue que la moitié de la carte passe par là. */
  wrap?: [number, number];
}

export interface Settings {
  mode: GameMode; fog: FogMode; mapId: string;
  attack: number; defense: number; baseIncome: number; startArmies: number;
  /** Une armée doit rester sur chaque territoire. Faux : on peut tout envoyer et laisser un territoire à 0. */
  guard: boolean;
  /** Ordre de passage : tiré au sort à chaque tour, ou cycle ABCD puis DCBA. Les deux existent dans war.app. */
  order: 'aleatoire' | 'cyclique';
  /** Fragments nécessaires pour une carte Renfort ; un fragment par tour avec au moins une conquête. */
  piecesPerCard: number; reinforceValue: number;
  /** Poids des contenus de coffre. */
  chest: Record<CardType, number>;
  factions: boolean;
  /** Effet d'une colline tenue sur les renforts du tour suivant. Négatif : la garder coûte. */
  hillIncome: number;
  /** Mode Creep, cumulable : des neutres mieux défendus gardent un coffre. */
  creep: boolean;
}

export interface Card { id: number; type: CardType; from: 'fragments' | 'coffre'; turn: number; hill?: number }
export interface PlayerState { alive: boolean; /** Mode Mission : ses territoires à tenir. Secret, voir `viewFor`. */ mission?: number[]; /** Coffres que ce joueur croit encore à prendre : tous au départ, puis corrigés par ce qu'il voit. */ chests?: number[]; faction: FactionId; /** peuples proposés au premier tour */ offer?: FactionId[]; cards: Card[]; pieces: number; /** Conquêtes ou combats du tour précédent, tenu seulement pour les peuples qui en vivent. */ gains?: number;
  /** Déguisement : le peuple que les autres lisent à la place du vrai, et s'il est tombé. */ guise?: FactionId; bare?: boolean;
  /** Zones déjà complétées au moins une fois, pour les peuples qui en vivent. */ zones?: number[];
  /** Régions possédées au moins une fois, pour les peuples qui les voient toujours. */ been?: number[];
  /** Renforts à perdre ce tour-ci à cause du pouvoir d'un autre. */ owed?: number;
  /** Graine des faux effectifs montrés ce tour-ci. */ veil?: number;
  /** Région de sa Reine ; -1 : tombée. */ queen?: number;
  /** Mondes imaginés par l'IA seulement : les joueurs qu'on sait plus nombreux. */ marks?: number[];
  /** Armées encore dues pour un Pacte du diable. Secret, comme tout ce qui touche au pacte. */ debt?: number;
  /** Renforts promis par une carte, pour un tour à venir. Secret. */ credit?: Credit[];
  /** Patates chaudes en main, connues de tous. */ potato?: number;
  /** A déjà utilisé sa renaissance. */ reborn?: boolean; /** tour d'élimination */ out?: number }
export interface GameState {
  settings: Settings; turn: number; rng: number;
  /** -1 = neutre */
  owner: number[]; armies: number[]; players: PlayerState[];
  /** Ordre de jeu cyclique : tiré au sort au tour 1, inversé un tour sur deux. */
  cycle: number[];
  /** Joueurs dont la longue-vue est active pendant le tour en cours de planification. */
  scouting: number[];
  /** Territoires dont le coffre n'a pas encore été pris. Absent : partie d'avant le mode Creep. */
  creeps?: number[];
  /** Ce que les autres croient voir là où un joueur déguisé est passé : effectif apparent, et ceux qui connaissent le vrai. */
  decoy?: Record<number, Decoy>;
  /** Leurres en place, un par territoire au plus. Secret : les autres joueurs n'en voient que l'effet. */ lures?: Lure[];
  /** Bombes à retardement, visibles de tous. */ fuses?: Fuse[];
  /** Armées bloquées ce tour-ci là où elles ont pris une région engluée. */ stuck?: Stuck[];
  /** Mondes imaginés par l'IA seulement : le ou les joueurs en tête, quand on le sait. */
  crown?: number[];
  winner: number | null; winBy?: WinBy;
}
export interface Stuck { t: number; n: number }
/** `n` armées imaginaires sur `t`, tant que `p` le tient, jusqu'à la fin du tour `until`. `zero` : une Embuscade, qui montre un territoire vide. */
export interface Lure { p: number; t: number; n: number; until: number; zero?: true }
/** `n` renforts en plus au tour `turn`. */
export interface Credit { turn: number; n: number; from: CardType }
/** Bombe à retardement posée sur `t`, qui explose à la fin du tour `until`. */
export interface Fuse { t: number; until: number }
export interface Decoy { n: number; who: number[] }

export interface Move { from: number; to: number; n: number }
export interface PlayedCard { id: number; target?: number; target2?: number }
export interface Orders { cards: PlayedCard[]; deploy: { t: number; n: number }[]; moves: Move[] }

/** Changement visible d'un territoire : [territoire, propriétaire, armées]. -2 = propriétaire inconnu, null = armées inconnues. */
export type Patch = [number, number, number | null];
export type GameEvent =
  | { k: 'card'; p: number; type: CardType; t?: number; t2?: number; n?: number | null; /** pari gagné ou perdu */ won?: boolean }
  | { k: 'deploy'; p: number; t: number; n: number | null }
  | { k: 'move'; p: number; /** null : départ caché, seulement dans les tours joués avant le 30 décembre 2026. */ from: number | null; to: number; n: number | null; result: 'transfert' | 'conquete' | 'echec'; def: number; lostA: number | null; lostD: number | null }
  | { k: 'annule'; p: number; from: number; to: number; why: 'perdu' | 'vide' }
  | { k: 'elimine'; p: number }
  /** `p` a abandonné avant la résolution : ses régions sont redevenues neutres, ou la partie s'est arrêtée s'il ne restait que deux joueurs. */
  | { k: 'abandon'; p: number }
  /** Pouvoir déclenché autour de la région `t` ; `p` est le joueur qui a ce pouvoir. `t` absent : hors de vue, ou plusieurs régions. */
  | { k: 'effet'; p: number; type: 'explosion' | 'repousse' | 'poignard' | 'peste' | 'vautour' | 'conversion' | 'squelette' | 'reine'; t?: number }
  /** `p` perdra `n` renforts au tour suivant. Lui seul le sait. */
  | { k: 'maudit'; p: number; n: number }
  /** Un joueur déguisé se révèle à tous. */
  | { k: 'demasque'; p: number }
  /** Le leurre de `p` sur `t` disparaît : territoire pris, ou durée écoulée. */
  | { k: 'leurre'; p: number; t: number; why: 'pris' | 'fini' }
  /** L'Embuscade de `p` sur `t` se révèle : on l'attaque, ou ses armées en sortent. */
  | { k: 'embuscade'; p: number; t: number }
  /** `p` reçoit une Patate chaude, d'un coffre ou du joueur `from`. */
  | { k: 'patate'; p: number; from?: number }
  /** La Bombe à retardement posée sur `t` explose. */
  | { k: 'boum'; p: -1; t: number }
  /** Une Chasse au trésor fait apparaître des coffres. */
  | { k: 'tresor'; p: number; ts: number[] }
  /** Renaissance. `t` : absent pour ceux qui ne voient pas la région. */
  | { k: 'renait'; p: number; t?: number; n: number }
  /** Un changement aperçu sans en connaître la cause (colline, brouillard léger). */
  | { k: 'vue'; p: -1 }
  /** `hill` : territoire du coffre (une colline dans les anciennes parties, un creep sinon). */
  | { k: 'coffre'; p: number; hill: number; type: CardType | null }
  | { k: 'fragment'; p: number; complete: boolean }
  | { k: 'victoire'; p: number; by: WinBy };
export type SeenEvent = GameEvent & { patch: Patch[] };

/** Ce qu'un joueur a le droit de savoir. C'est la seule chose envoyée aux clients et aux IA. */
export interface View {
  settings: Settings; turn: number; me: number;
  owner: number[]; armies: (number | null)[];
  /** `hush` : son peuple reste secret jusqu'à la fin du premier tour. */
  players: { alive: boolean; faction: FactionId; out?: number; hush?: true; reborn?: true; /** Région de sa Reine, connue de tous ; -1 : tombée. */ queen?: number; potato?: number }[];
  /** Peuples proposés, tant que je n'ai pas choisi. */
  offer?: FactionId[];
  cards: Card[]; pieces: number; income: number;
  /** Mode Mission : mes territoires à tenir. */
  mission?: number[];
  /** Partie finie : la mission de chacun est révélée. */
  missions?: number[][];
  /** Mon compteur du tour précédent, si mon peuple en vit. */ gains?: number;
  /** Zones que j'ai complétées, si mon peuple en vit. */ zones?: number;
  /** Mes zones complètes dont le bonus est cassé. */ broken?: number[];
  /** Mes armées bloquées ce tour-ci. */ stuck?: Stuck[];
  /** Régions que j'ai possédées, si mon peuple les voit toujours. */ been?: number[];
  /** Renforts perdus ce tour-ci à cause du pouvoir d'un autre, déjà retirés de `income`. */ owed?: number;
  /** Armées que je dois encore au diable, et celles qu'il prend ce tour-ci, déjà retirées de `income`. */ debt?: number; due?: number;
  /** Mes leurres et embuscades en place. */ lures?: Lure[];
  /** Renforts qu'une carte m'a promis, ceux de ce tour-ci déjà comptés dans `income`. */ credit?: Credit[];
  /** Bombes à retardement. */ fuses?: Fuse[];
  /** Je passe encore pour un neutre. */ disguised?: true;
  /** Les joueurs contre qui mon bonus d'attaque compte : ceux en tête (Régicides) ou plus nombreux que moi (Duellistes). */ crown?: number[];
  /** Coffres à prendre, pour ce que le joueur en sait : une prise hors de sa vue n'y change rien. */
  creeps?: number[];
  winner: number | null; winBy?: WinBy;
}
