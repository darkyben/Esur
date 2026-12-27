import type { Stats, Tally } from './results';
import type { FactionId, Orders, SeenEvent, Settings, View } from './types';
export type Theme = 'fantastique' | 'spatial';
export interface Seat { name: string; bot: boolean; faction: FactionId; committed: boolean; empty?: boolean }
export interface Replay { turn: number; owner: number[]; armies: (number | null)[]; events: SeenEvent[] }
export interface Packet {
  code: string; status: 'lobby' | 'playing' | 'over'; theme: Theme; me: number; host: boolean;
  settings: Settings; seats: Seat[];
  view: View | null; orders: Orders | null; replay: Replay | null;
  /** Échéance du tour (ms), ou null sans limite de temps. */
  deadline: number | null; turnHours: number | null;
  /** Partie finie : où en est la revanche. */
  rematch?: Rematch;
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
export interface GameSummary { code: string; status: Packet['status']; theme: Theme; turn: number; names: string[]; myTurn: boolean; deadline: number | null }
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
export interface NewGame { mapId?: string; mode: Settings['mode']; fog: Settings['fog']; theme: Theme; players: number; bots: number; turnHours: number | null; factions: boolean; faction?: FactionId; creep?: boolean }
export const BOT_NAMES = ['Morgane', 'Gwenc’hlan', 'Nominoë', 'Dahut', 'Merlin'];
/** Temps laissé au perdant pour choisir la carte de la revanche. */
export const REMATCH_HOURS = 12;
export const TURN_HOURS = [24, 72, 168];
export const EMPTY: Orders = { cards: [], deploy: [], moves: [] };
