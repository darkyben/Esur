import type { MapDef } from '../types';
import { australie } from './australie';
import { bretagne } from './bretagne';
import { bretagne2 } from './bretagne2';
import { cloitre } from './cloitre';
import { france } from './france';
import { gues } from './gues';
import { japon } from './japon';
import { kelt } from './kelt';
import { loire } from './loire';
import { miniworld } from './miniworld';
import { royaume } from './royaume';
import { paris } from './paris';
import { taiwan } from './taiwan';
import { tremac } from './tremac';

/** Toutes les cartes, pour le serveur, les tests et les outils. Dans la page du jeu, vite.config.ts met ./none à la place :
 *  chaque carte y arrive à la demande (src/client/cartes.ts). */
export const ALL: Record<string, MapDef> = { bretagne, bretagne2, japon, taiwan, tremac, gues, cloitre, miniworld, kelt, france, royaume, paris, australie, loire };
