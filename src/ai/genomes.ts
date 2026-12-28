import collines from './genome.collines.json';
import conquete from './genome.conquete.json';
import mission from './genome.mission.json';
import type { GameMode } from '../engine/engine';
import { GENES, type Genome } from './bot';
export const genomeFor = (m: GameMode): Genome => ({ ...GENES, ...{ conquete, collines, mission }[m].genome });
