import type { Stats, Tally } from './results';
import type { FactionId, Orders, SeenEvent, Settings, View } from './types';
export type Theme = 'fantastique' | 'spatial';
export interface Seat { name: string; bot: boolean; faction: FactionId; committed: boolean }
export interface Replay { turn: number; owner: number[]; armies: (number | null)[]; events: SeenEvent[] }
export interface Packet {
  code: string; status: 'lobby' | 'playing' | 'over'; theme: Theme; me: number; host: boolean;
  settings: Settings; seats: Seat[];
  view: View | null; orders: Orders | null; replay: Replay | null;
  /** Échéance du tour (ms), ou null sans limite de temps. */
  deadline: number | null; turnHours: number | null;
  /** Dans le salon : ceux dont on attend la réponse. */
  invited?: string[];
}
export const MAX_SEATS = 5;
export interface GameSummary { code: string; status: Packet['status']; theme: Theme; turn: number; names: string[]; myTurn: boolean; deadline: number | null; /** absents des anciennes parties */ map?: string; mode?: Settings['mode'] }
/** Une invitation reçue, tant que la partie n'a pas commencé. */
export interface Invite { code: string; by: string; map: string; mode: Settings['mode']; names: string[] }
/** `id` : identifiant public d'un joueur, sans valeur secrète. */
export interface Person { id: string; name: string }
export interface Friends { link: string; friends: (Person & { games: number })[]; incoming: Person[]; outgoing: Person[]; /** déjà croisés en partie */ known: Person[] }
export interface Me { name: string; account: boolean }
/** Un joueur dans une partie finie. `me` désigne celui qui lit. */
export interface SeatResult { name: string; bot: boolean; rank: number; quit?: boolean; me?: boolean }
/** Une ligne d'historique. */
export interface PastGame { id: number; ended: number; solo: boolean; code: string | null; mode: Settings['mode']; map: string; theme: Theme; turns: number; rank: number; won: boolean; quit: boolean; by: 'collines' | 'elimination' | null; seats: SeatResult[] }
/** Le film d'une partie finie : un cliché par tour à partir du tour `from`, et les compteurs de chaque joueur (null si la partie date d'avant les statistiques). */
export interface Archive { map: string; from: number; frames: string[]; tally: Tally[] | null }
export interface Rival { name: string; games: number; wins: number; losses: number }
export interface Profile { me: Me; since: number; recovery: boolean; stats: Record<StatScope, Stats>; rivals: Rival[] }
export type StatScope = 'tous' | 'amis' | 'ia';
/** Une partie solo terminée, envoyée par l'appareil qui l'a jouée. */
export interface SoloReport { id: string; ended: number; mode: Settings['mode']; theme: Theme; turns: number; by: PastGame['by']; seats: SeatResult[]; archive: Archive }
/** Un pseudo tel qu'il est enregistré. La clé du mot de passe en dépend : client et serveur doivent le nettoyer pareil. */
export const cleanName = (n: string) => n.normalize('NFC').replace(/[\p{C}<>]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 20).trim();
export interface NewGame { mapId?: string; mode: Settings['mode']; fog: Settings['fog']; theme: Theme; /** solo seulement : en ligne, la partie s'adapte aux présents */ players?: number; bots?: number; /** amis à inviter */ friends?: string[]; turnHours: number | null; factions: boolean; faction?: FactionId; creep?: boolean }
export const BOT_NAMES = ['Morgane', 'Gwenc’hlan', 'Nominoë', 'Dahut', 'Merlin'];
export const TURN_HOURS = [24, 72, 168];
export const EMPTY: Orders = { cards: [], deploy: [], moves: [] };
