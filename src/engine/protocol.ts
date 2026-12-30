import type { Stats, Tally } from './results';
import type { ColorId, Look } from './look';
import type { GameMode, Orders, SeenEvent, Settings, View, WinBy } from './types';
export type Theme = 'fantastique' | 'spatial';
/** `crest` : blason choisi (absent : tiré du nom). `color` : couleur dans cette partie (absente des anciennes : celle de la place). */
export interface Seat { name: string; bot: boolean; committed: boolean; /** a abandonné : spectateur */ quit?: boolean; crest?: string; color?: ColorId }
export interface Replay { turn: number; owner: number[]; armies: (number | null)[]; /** coffres connus avant la résolution */ creeps?: number[]; events: SeenEvent[] }
export interface Packet {
  code: string; status: 'lobby' | 'playing' | 'over'; theme: Theme; me: number; host: boolean;
  settings: Settings; seats: Seat[];
  view: View | null; orders: Orders | null; replay: Replay | null;
  /** Échéance du tour (ms), ou null sans limite de temps. */
  deadline: number | null; turnHours: number | null;
  /** Partie finie : où en est la revanche. */
  rematch?: Rematch;
  /** Partie finie : le premier tour du replay complet. Absent si la partie n'a pas été enregistrée. */
  film?: number;
  /** Dans le salon : ceux dont on attend la réponse. */
  invited?: string[];
}
export interface Rematch {
  /** Le perdant, qui choisit la carte. -1 : plus personne ne veut rejouer. */
  picker: number; name: string;
  /** Celui qui lit peut choisir maintenant. */
  can: boolean;
  /** Passé ce moment, tous les joueurs peuvent choisir. null : pas d'attente (un seul humain). */
  until: number | null;
  /** Places qui ne rejouent pas. */
  out: number[];
  /** La revanche lancée. */
  code: string | null; map: string | null;
}
export const MODE_NAMES: Record<GameMode, string> = { conquete: 'Conquête', collines: 'Trois collines', mission: 'Mission secrète' };
export const MAX_SEATS = 5;
export interface GameSummary { code: string; status: Packet['status']; theme: Theme; turn: number; names: string[]; myTurn: boolean; deadline: number | null; /** absents des anciennes parties */ map?: string; mode?: Settings['mode'] }
/** Une partie qui attend ce joueur. */
export interface Waiting { code: string; deadline: number | null }
/** Une invitation reçue, tant que la partie n'a pas commencé. */
export interface Invite { code: string; by: string; map: string; mode: Settings['mode']; names: string[] }
/** `id` : identifiant public d'un joueur, sans valeur secrète. */
export interface Person extends Look { id: string; name: string }
export interface Friends { link: string; /** demandes d'ami et invitations dans un clan, sans réponse */ requests: number; friends: (Person & { games: number })[]; incoming: Person[]; outgoing: Person[]; /** déjà croisés en partie */ known: Person[] }
export interface Me extends Look { name: string; account: boolean }
/** Un joueur dans une partie finie. `me` désigne celui qui lit. */
export interface SeatResult extends Look { name: string; bot: boolean; rank: number; quit?: boolean; me?: boolean }
/** Une ligne d'historique. */
export interface PastGame { id: number; ended: number; solo: boolean; code: string | null; mode: Settings['mode']; map: string; theme: Theme; turns: number; rank: number; won: boolean; quit: boolean; by: WinBy | null; seats: SeatResult[] }
/** Le film d'une partie finie : un cliché par tour à partir du tour `from`, et les compteurs de chaque joueur (null si la partie date d'avant les statistiques). */
export interface Archive { map: string; from: number; frames: string[]; tally: Tally[] | null }
export interface Rival extends Look { name: string; games: number; wins: number; losses: number }
export interface Profile { me: Me; since: number; recovery: boolean; stats: Record<StatScope, Stats>; rivals: Rival[] }
/** Une partie finie vue depuis le profil d'un autre : sans code ni numéro, donc sans accès à la partie. `me` désigne le joueur du profil. */
export type PublicGame = Omit<PastGame, 'id' | 'code' | 'solo'>;
/** Ce que tout le monde peut lire d'un compte. Seules y figurent les parties en ligne terminées à plusieurs humains. `me` : c'est celui qui lit. */
export interface PublicProfile extends Look {
  clans: ClanCard[];
  name: string; since: number; me: boolean; rank: number | null; stats: Stats;
  maps: { map: string; games: number; wins: number }[];
  /** `id` absent : joueur invité, sans profil. */
  rivals: (Rival & { id?: string; me?: boolean })[]; games: PublicGame[];
}
export type StatScope = 'tous' | 'amis' | 'ia';
/** Une partie solo terminée, envoyée par l'appareil qui l'a jouée. */
export interface SoloReport { id: string; ended: number; mode: Settings['mode']; theme: Theme; turns: number; by: PastGame['by']; seats: SeatResult[]; archive: Archive }
/** Un pseudo tel qu'il est enregistré. La clé du mot de passe en dépend : client et serveur doivent le nettoyer pareil. */
export const cleanName = (n: string, max = 20) => n.normalize('NFC').replace(/[\p{C}<>]/gu, '').trim().replace(/\s+/g, ' ').slice(0, max).trim();
export const CLAN_NAME = 30, CLAN_MEMBERS = 30;
export const cleanClan = (n: string) => cleanName(n, CLAN_NAME);
/** `account` : a un compte (sinon, invité). */
export interface ClanMember extends Person { admin: boolean; account: boolean; me?: boolean }
/** Un clan vu par un joueur : `member` et `admin` parlent de lui. */
export interface Clan { id: string; name: string; banner: string; since: number; member: boolean; admin: boolean; members: ClanMember[]; /** admins seulement : invités sans réponse, et lien secret qui fait entrer dans le clan */ invited?: Person[]; link?: string }
export interface ClanCard { id: string; name: string; banner: string; members: number }
export interface ClanInvite extends ClanCard { by: string }
export interface Clans { clans: Clan[]; invites: ClanInvite[] }
export interface NewGame { mapId?: string; mode: Settings['mode']; fog: Settings['fog']; theme: Theme; /** solo seulement : en ligne, la partie s'adapte aux présents */ players?: number; bots?: number; /** amis et membres de mes clans à inviter */ friends?: string[]; turnHours: number | null; factions: boolean; creep?: boolean }
export const BOT_NAMES = ['Morgane', 'Gwenc’hlan', 'Nominoë', 'Dahut', 'Merlin'];
/** Temps laissé au perdant pour choisir la carte de la revanche. */
export const REMATCH_HOURS = 12;
export const TURN_HOURS = [24, 72, 168];
export const EMPTY: Orders = { cards: [], deploy: [], moves: [] };
