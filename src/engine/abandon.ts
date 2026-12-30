import { NEUTRAL } from './engine';
import type { GameState, Patch } from './types';

/** Armées d'une région vide rendue aux neutres : elle ne doit pas se prendre sans combattre. */
export const LEFT_ARMIES = 2;

/**
 * Le joueur `p` abandonne, entre deux résolutions. À deux, la partie s'arrête sur la carte telle qu'elle est et l'autre gagne.
 * À plus, ses régions redeviennent aussitôt neutres avec leurs armées, et il voit tout, comme un éliminé.
 * Les joueurs simulés n'abandonnent jamais : cette règle n'a pas de double en Rust.
 */
export function surrender(prev: GameState, p: number): { state: GameState; patch: Patch[] } {
  const s = structuredClone(prev), me = s.players[p]; if (!me?.alive || s.winner !== null) return { state: s, patch: [] };
  const rest = s.players.flatMap((x, i) => (x.alive && i !== p ? [i] : []));
  if (rest.length === 1) { s.winner = rest[0]; s.winBy = 'abandon'; return { state: s, patch: [] }; }
  const patch: Patch[] = [];
  s.owner.forEach((o, t) => { if (o !== p) return; s.owner[t] = NEUTRAL; s.armies[t] ||= LEFT_ARMIES; delete s.decoy?.[t]; patch.push([t, NEUTRAL, s.armies[t]]); });
  me.alive = false; me.out = s.turn; me.cards = []; delete me.potato; if (me.queen !== undefined) me.queen = -1;
  // Ce qu'il laissait croire aux autres tombe avec lui. Ses bombes à retardement, visibles de tous, restent posées.
  for (const [t, d] of Object.entries(s.decoy ?? {})) if (d.who.every((x) => x === p)) delete s.decoy![+t];
  if (s.lures) { s.lures = s.lures.filter((l) => l.p !== p); if (!s.lures.length) delete s.lures; }
  if (s.stuck) { s.stuck = s.stuck.filter((x) => s.owner[x.t] !== NEUTRAL); if (!s.stuck.length) delete s.stuck; }
  s.scouting = s.scouting.filter((x) => x !== p);
  return { state: s, patch };
}
