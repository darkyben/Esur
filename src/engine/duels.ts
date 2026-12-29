import { FACTIONS, MAPS } from './engine';
import { unpack, type Film } from './film';
import type { FactionId } from './types';

/**
 * Qui a attaqué qui, dans une partie finie. Un résumé court par partie, calculé une seule fois à partir du replay :
 * les statistiques d'un clan n'ont ensuite que des additions à faire.
 * Changer un calcul : augmenter DUELS_VERSION, les parties sont alors relues à la prochaine visite.
 */
export const DUELS_VERSION = 1;

/** Ce que le joueur `a` a fait au joueur `b`. */
export interface Duel {
  a: number; b: number;
  /** Attaques jouées, et parmi elles les régions prises. */ hits: number; won: number;
  /** Armées envoyées, tuées, perdues. */ sent: number; kill: number; lost: number;
  /** Choix de cible : fois où `a` attaquait un joueur en pouvant viser `b` ou quelqu'un d'autre ; fois où il a visé `b` ; fois attendues d'après les frontières. */
  opp: number; pick: number; exp: number;
  /** Ripostes : tours où `a`, attaqué par `b` au tour d'avant, pouvait lui répondre ; tours où il l'a fait. */ due: number; back: number;
  /** Tour de sa première attaque contre `b`, 0 s'il n'y en a pas. */ first: number;
  /** `a` a pris la dernière région de `b`. */ out?: true;
  /** Le combat le plus meurtrier : tour, région, armées envoyées, tuées, perdues, prise (1) ou non (0). */ top?: [number, number, number, number, number, number];
}
/** Deux joueurs dans une partie : tours de frontière commune, et parmi eux ceux où ils se sont battus. */
export interface Near { a: number; b: number; turns: number; war: number }
export interface GameDuels {
  factions: FactionId[];
  /** Premier tour enregistré. null : partie d'avant le replay, sans combats. */
  from: number | null;
  duels: Duel[]; near: Near[];
}
/** Qui tenait vraiment chaque place : `null` pour une IA, sinon le tour à partir duquel l'IA l'a reprise. */
export type Held = (number | null)[];

/** `auto` : les [tour, place] joués par l'IA à la place d'un absent. Ses choix ne sont pas ceux du joueur. */
export function duelsOf(f: Pick<Film, 'from' | 'owner' | 'armies' | 'turns' | 'settings'>, factions: FactionId[], held: Held, auto: [number, number][] = []): GameDuels {
  const T = MAPS[f.settings.mapId].territories, P = factions.length, owner = f.owner.slice(), away = new Set(auto.map(([t, p]) => t + ':' + p));
  const duels = new Map<number, Duel>(), near = new Map<number, Near>();
  const duel = (a: number, b: number) => { let d = duels.get(a * 9 + b); if (!d) duels.set(a * 9 + b, d = { a, b, hits: 0, won: 0, sent: 0, kill: 0, lost: 0, opp: 0, pick: 0, exp: 0, due: 0, back: 0, first: 0 }); return d; };
  // Un joueur déguisé passe pour un neutre : personne ne choisit de l'attaquer tant qu'il n'est pas démasqué.
  const masked = factions.map((x) => !!FACTIONS[x].disguise), known = (o: number) => o >= 0 && !masked[o];
  let past = new Set<number>(); // attaques du tour précédent, « attaquant × 9 + cible »
  unpack(f).forEach((events, k) => {
    const turn = f.from + k, start = owner.slice(), real = (p: number) => p >= 0 && held[p] !== null && turn < held[p]!, mind = (p: number) => real(p) && !away.has(turn + ':' + p);
    const touch = new Set<number>(); start.forEach((o, t) => { if (o >= 0) for (const n of T[t].adj) if (start[n] >= 0 && start[n] !== o) touch.add(o * 9 + start[n]); });
    const chosen = new Set<number>(), now = new Set<number>(), taker: number[] = [];
    for (const e of events) {
      if (e.k === 'demasque') masked[e.p] = false;
      if ((e.k === 'move' || e.k === 'annule') && mind(e.p) && e.from !== null && !chosen.has(e.from)) {
        // Le choix se juge sur la carte du début du tour, la seule que le joueur voyait en donnant ses ordres.
        const aim = start[e.to], around = T[e.from].adj.filter((n) => start[n] !== e.p && known(start[n]));
        if (aim !== e.p && known(aim) && T[e.from].adj.includes(e.to)) {
          chosen.add(e.from); const foes = [...new Set(around.map((n) => start[n]))];
          if (foes.length > 1) for (const q of foes) if (real(q)) { const d = duel(e.p, q); d.opp++; d.exp += around.filter((n) => start[n] === q).length / around.length; if (q === aim) d.pick++; }
        }
      }
      if (e.k === 'move' && e.def >= 0 && e.def !== e.p) {
        if (e.result === 'conquete') taker[e.def] = e.p;
        if (mind(e.p) && real(e.def)) {
          const d = duel(e.p, e.def), n = e.n ?? 0, kill = e.lostD ?? 0, lost = e.lostA ?? 0, won = e.result === 'conquete' ? 1 : 0;
          d.hits++; d.won += won; d.sent += n; d.kill += kill; d.lost += lost; d.first ||= turn; now.add(e.p * 9 + e.def);
          if (!d.top || kill + lost > d.top[3] + d.top[4]) d.top = [turn, e.to, n, kill, lost, won];
        }
      }
      if (e.k === 'elimine') { const by = taker[e.p] ?? -1; if (real(e.p) && mind(by)) duel(by, e.p).out = true; }
      for (const [t, o] of e.patch) owner[t] = o;
    }
    for (let a = 0; a < P; a++) for (let b = 0; b < P; b++) {
      if (a === b || !real(a) || !real(b)) continue;
      if (past.has(b * 9 + a) && touch.has(a * 9 + b) && mind(a)) { const d = duel(a, b); d.due++; if (now.has(a * 9 + b)) d.back++; }
      if (a > b) continue;
      const war = now.has(a * 9 + b) || now.has(b * 9 + a); if (!war && !touch.has(a * 9 + b)) continue;
      const n = near.get(a * 9 + b) ?? { a, b, turns: 0, war: 0 }; near.set(a * 9 + b, n); n.turns++; if (war) n.war++;
    }
    past = now;
  });
  return { factions, from: f.from, duels: [...duels.values()].map((d) => ({ ...d, exp: Math.round(d.exp * 1000) / 1000 })), near: [...near.values()] };
}
