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
}
export interface GameSummary { code: string; status: Packet['status']; theme: Theme; turn: number; names: string[]; myTurn: boolean; deadline: number | null }
export interface Me { name: string; account: boolean }
export interface NewGame { mode: Settings['mode']; fog: Settings['fog']; theme: Theme; players: number; bots: number; turnHours: number | null; factions: boolean; faction?: FactionId }
export const BOT_NAMES = ['Morgane', 'Gwenc’hlan', 'Nominoë', 'Dahut', 'Merlin'];
export const TURN_HOURS = [24, 72, 168];
export const EMPTY: Orders = { cards: [], deploy: [], moves: [] };
