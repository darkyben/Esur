import { type Orders, type View } from '../engine/engine';
import { botOrders } from './bot';
import { genomeFor } from './genomes';
import { newMemory, type Memory } from './memory';
import { GAME_BUDGET, thinkOrders } from './think';

/** Les IA d'une partie et leurs souvenirs. Rien n'est sauvegardé : après une reprise, elles repartent de ce qu'elles voient. */
export class Minds {
  private memory: Memory[] = [];
  /** `careful` faux : ordres instantanés, pour finir une partie que plus personne ne joue. */
  orders(v: View, rand: () => number, careful = true): Orders {
    if (!careful) return botOrders(v, genomeFor(v.settings.mode), rand);
    if (!this.memory[v.me] || this.memory[v.me].turn >= v.turn) this.memory[v.me] = newMemory(v); // partie neuve ou revanche
    return thinkOrders(v, GAME_BUDGET, rand, this.memory[v.me]);
  }
}
