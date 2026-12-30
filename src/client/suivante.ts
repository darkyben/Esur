import type { Waiting } from '../engine/protocol';

/* Quelle partie ouvrir ensuite : sans page ni réseau, pour être testé seul. Le bouton est dans attendu.ts. */
export interface Here { code: string; /** elle attend mes ordres ; indéfini si seul le serveur le sait (revanche à choisir) */ mine?: boolean; deadline: number | null }
/** L'échéance la plus proche d'abord. L'ordre ne dépend que des parties : on en fait le tour sans en sauter. */
export const byDeadline = (l: Waiting[]) => [...l].sort((a, b) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || (a.code < b.code ? -1 : 1));
/** La partie ouverte est mieux connue ici que dans l'annuaire du serveur, prévenu un instant après elle. */
export const merge = (l: Waiting[], o: Here | null): Waiting[] => !o || o.mine === undefined ? l : [...l.filter((x) => x.code !== o.code), ...(o.mine ? [{ code: o.code, deadline: o.deadline }] : [])];
/** La partie à ouvrir depuis `from` : la suivante dans l'ordre, jamais celle où l'on est déjà. */
export function nextOf(l: Waiting[], from?: string): string | null {
  const o = byDeadline(l).map((x) => x.code), i = from ? o.indexOf(from) : -1, to = o[(i + 1) % o.length];
  return !to || to === from ? null : to;
}
/** Le titre de l'onglet. */
export const titleFor = (n: number) => (n ? `(${n}) À toi de jouer · LASTOMBÉ` : 'LASTOMBÉ');
