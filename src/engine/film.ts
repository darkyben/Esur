import type { Look } from './look';
import type { GameState, Resolution } from './engine';
import type { FactionId, Patch, SeenEvent, Settings, WinBy } from './types';

/**
 * Le replay complet d'une partie : ce qui s'est vraiment passé, sans brouillard, dans l'ordre d'exécution.
 * On garde les résultats, jamais les ordres : une règle changée plus tard ne change pas les parties déjà jouées.
 * Il révèle tous les secrets : il ne quitte le serveur qu'une fois la partie finie.
 */
export interface Start { from: number; owner: number[]; armies: number[]; creeps: number[] }
/** Un événement serré : [lettre, nombres...] pour les plus fréquents, l'événement entier pour les autres. */
export type Packed = (string | number)[] | SeenEvent;
export interface Film extends Start {
  code: string; settings: Settings; seats: (Look & { name: string; bot: boolean; faction: FactionId })[]; me: number;
  /** Un élément par tour, à partir du tour `from`. */
  turns: Packed[][];
  missions?: number[][]; winner: number; winBy?: WinBy;
}
const RESULTS = ['transfert', 'conquete', 'echec'] as const;

export const startOf = (s: GameState): Start => ({ from: s.turn, owner: s.owner.slice(), armies: s.armies.slice(), creeps: s.creeps?.slice() ?? [] });

/** Les changements qu'un renfort ou un déplacement implique à lui seul. */
function implied(e: SeenEvent, owner: number[], armies: number[]): Patch[] {
  const out = new Map<number, [number, number]>();
  if (e.k === 'deploy') out.set(e.t, [owner[e.t], armies[e.t] + e.n!]);
  if (e.k === 'move') {
    const n = e.n!, a = e.from!, b = e.to;
    if (e.result === 'transfert') { out.set(a, [owner[a], armies[a] - n]); out.set(b, [owner[b], armies[b] + n]); }
    else if (e.result === 'conquete') { out.set(a, [owner[a], armies[a] - n]); out.set(b, [e.p, n - e.lostA!]); }
    else { out.set(a, [owner[a], armies[a] - e.lostA!]); out.set(b, [owner[b], armies[b] - e.lostD!]); }
  }
  return [...out].filter(([t, [o, x]]) => o !== owner[t] || x !== armies[t]).sort((x, y) => x[0] - y[0]).map(([t, [o, x]]) => [t, o, x]);
}
const put = (patch: Patch[], owner: number[], armies: number[]) => { for (const [t, o, a] of patch) { owner[t] = o; armies[t] = a!; } };

/** Le tour qui vient d'être résolu, prêt à être gardé. `before` : l'état avant la résolution. */
export function packTurn(before: GameState, res: Resolution): Packed[] {
  const owner = before.owner.slice(), armies = before.armies.slice(), out: Packed[] = [];
  const add = (e: SeenEvent) => {
    // Un événement n'est serré que si sa version courte redonne exactement les mêmes changements.
    const short = (e.k === 'deploy' || e.k === 'move') && JSON.stringify(implied(e, owner, armies)) === JSON.stringify(e.patch);
    out.push(!short ? e : e.k === 'deploy' ? ['d', e.p, e.t, e.n!] : e.k === 'move' ? ['m', e.p, e.from!, e.to, e.n!, RESULTS.indexOf(e.result), e.def, e.lostA!, e.lostD!] : e);
    put(e.patch, owner, armies);
  };
  res.full.forEach(add);
  // Filet : un changement que le moteur n'aurait pas raconté est gardé quand même.
  const rest: Patch[] = []; res.state.owner.forEach((o, t) => { if (o !== owner[t] || res.state.armies[t] !== armies[t]) rest.push([t, o, res.state.armies[t]]); });
  if (rest.length) add({ k: 'vue', p: -1, patch: rest });
  return out;
}
/** Déplie tous les tours. */
export function unpack(f: Pick<Film, 'owner' | 'armies' | 'turns'>): SeenEvent[][] {
  const owner = f.owner.slice(), armies = f.armies.slice();
  return f.turns.map((turn) => turn.map((x) => {
    let e: SeenEvent;
    if (!Array.isArray(x)) e = x;
    else {
      const [k, p, a, b, n, r, def, lostA, lostD] = x as [string, ...number[]];
      e = k === 'd' ? { k: 'deploy', p, t: a, n: b, patch: [] } : { k: 'move', p, from: a, to: b, n, result: RESULTS[r], def, lostA, lostD, patch: [] };
      e.patch = implied(e, owner, armies);
    }
    put(e.patch, owner, armies); return e;
  }));
}
/** Assemble le film d'une partie finie. */
export function filmOf(s: GameState, start: Start, turns: Packed[][], code: string, me: number, seats: (Look & { name: string; bot: boolean })[]): Film {
  return { ...start, turns, code, me, settings: s.settings, seats: seats.map((x, i) => ({ ...x, faction: s.players[i].faction })), winner: s.winner!, winBy: s.winBy, ...(s.settings.mode === 'mission' ? { missions: s.players.map((p) => p.mission ?? []) } : {}) };
}
