import { FUSE_TURNS, type SeenEvent } from '../engine/engine';
import { unpack, type Film } from '../engine/film';
import type { Effect } from './mapview';

/** Ce qui change les coffres et les bombes : événement, nature, territoire, tour de l'explosion. */
type Site = [number, 'coffre' | 'pris' | 'bombe' | 'boum', number, number];
export interface Tally { armies: number; attacks: number; lost: number; gained: number }
const FIELDS = 4, STEP = 64;

/** Le déroulé d'une partie, événement par événement : carte et compteurs après n'importe lequel d'entre eux. */
export class Story {
  events: SeenEvent[] = []; /** tour de chaque événement */ turnOf: number[] = []; /** premier événement de chaque tour */ first: number[] = [];
  readonly count: number; private sums: Int32Array; private lead: Int8Array;
  private keep: { owner: number[]; armies: number[] }[] = []; private cur = { n: 0, owner: [] as number[], armies: [] as number[] };

  constructor(public film: Film) {
    unpack(film).forEach((turn, k) => { this.first.push(this.events.length); for (const e of turn) { this.events.push(e); this.turnOf.push(film.from + k); } });
    const P = this.count = film.seats.length, N = this.events.length, owner = film.owner.slice(), armies = film.armies.slice(), now = new Int32Array(P * FIELDS);
    this.sums = new Int32Array((N + 1) * P * FIELDS); this.lead = new Int8Array(N + 1);
    owner.forEach((o, t) => { if (o >= 0) now[o * FIELDS] += armies[t]; });
    let top = -1; const note = (n: number) => {
      this.sums.set(now, n * P * FIELDS); let max = 0; for (let p = 0; p < P; p++) max = Math.max(max, now[p * FIELDS]);
      // À égalité, la couronne reste où elle est.
      if (!max) top = -1; else if (top < 0 || now[top * FIELDS] < max) { top = 0; while (now[top * FIELDS] < max) top++; }
      this.lead[n] = top;
    };
    note(0);
    this.events.forEach((e, i) => {
      if (i % STEP === 0) this.keep.push({ owner: owner.slice(), armies: armies.slice() });
      const add = (p: number, f: number, v: number) => { if (p >= 0) now[p * FIELDS + f] += v; };
      if (e.k === 'deploy') add(e.p, 3, e.n!);
      if (e.k === 'move' && e.result !== 'transfert') { add(e.p, 1, 1); add(e.p, 2, e.lostA!); add(e.def, 2, e.lostD!); }
      if (e.k === 'renait') add(e.p, 3, e.n);
      if (e.k === 'boum') add(owner[e.t], 2, armies[e.t]);
      if (e.k === 'card' && e.type === 'colons' && e.won) add(e.p, 3, armies[e.t!]); // la garnison change de camp
      if (e.k === 'tresor') this.sites.push(...e.ts.map((t): Site => [i, 'coffre', t, i]));
      if (e.k === 'coffre') this.sites.push([i, 'pris', e.hill, i]);
      if (e.k === 'card' && e.type === 'retard') this.sites.push([i, 'bombe', e.t!, this.turnOf[i] + FUSE_TURNS]);
      if (e.k === 'boum') this.sites.push([i, 'boum', e.t, i]);
      for (const [t, o, a] of e.patch) {
        // Bombes, explosions, repousses : ce que la case gagne ou perd sans changer de main. Un échange, lui, ne tue personne.
        if (o === owner[t] && (e.k === 'effet' || (e.k === 'card' && (e.type === 'bombe' || e.type === 'appel')))) add(o, a! < armies[t] ? 2 : 3, Math.abs(a! - armies[t]));
        add(owner[t], 0, -armies[t]); add(o, 0, a!); owner[t] = o; armies[t] = a!;
      }
      note(i + 1);
    });
    this.reset(0);
  }
  private reset(k: number) { const s = this.keep[k] ?? this.film; this.cur = { n: k * STEP, owner: s.owner.slice(), armies: s.armies.slice() }; }
  /** La carte après `n` événements. À lire tout de suite : l'objet est réutilisé. */
  state(n: number): { owner: number[]; armies: number[] } {
    if (n < this.cur.n || n > this.cur.n + STEP * 2) this.reset(Math.max(0, Math.min(this.keep.length - 1, Math.floor(n / STEP))));
    for (; this.cur.n < n; this.cur.n++) for (const [t, o, a] of this.events[this.cur.n].patch) { this.cur.owner[t] = o; this.cur.armies[t] = a!; }
    return this.cur;
  }
  armies(n: number, p: number) { return this.sums[(n * this.count + p) * FIELDS]; }
  stats(n: number): Tally[] { return Array.from({ length: this.count }, (_, p) => { const i = (n * this.count + p) * FIELDS, s = this.sums; return { armies: s[i], attacks: s[i + 1], lost: s[i + 2], gained: s[i + 3] }; }); }
  leader(n: number) { return this.lead[n]; }
  private sites: Site[] = [];
  /** Coffres encore fermés et bombes à retardement encore posées après `n` événements. */
  marks(n: number): { creeps: Set<number>; fuses: Map<number, number> } {
    const creeps = new Set(this.film.creeps), fuses = new Map<number, number>(), turn = this.turnOf[Math.min(n, this.turnOf.length - 1)];
    for (const [i, k, t, x] of this.sites) { if (i >= n) break; if (k === 'coffre') creeps.add(t); else if (k === 'pris') creeps.delete(t); else if (k === 'bombe') { if (!fuses.has(t)) fuses.set(t, x); } else fuses.delete(t); }
    for (const [t, until] of fuses) fuses.set(t, Math.max(1, until - turn + 1)); return { creeps, fuses };
  }
}

export type Preset = 'resume' | 'detail';
/** Un événement dans le temps : `start` l'annonce, `hit` change la carte, `end` éteint les effets. En millisecondes. */
export interface Shot { start: number; hit: number; end: number }
const INTRO = 550, OUTRO = 1300, SUMMARY = 45000, TURN = 300, SMOOTH = 160;

/** Durée d'un événement en détail, en ms. 0 : il s'applique sans qu'on s'y arrête. */
function detailMs(e: SeenEvent): number {
  switch (e.k) {
    case 'deploy': return 350;
    case 'move': return e.result === 'transfert' ? 450 : 850;
    case 'card': return 800;
    case 'effet': return 600;
    case 'coffre': return 600;
    case 'leurre': case 'embuscade': return 500;
    case 'patate': return 700;
    case 'boum': case 'tresor': return 900;
    case 'renait': case 'elimine': case 'abandon': case 'demasque': return 900;
    case 'annule': return 400;
    default: return 0; // fragments, malédictions, victoire : rien à voir sur la carte
  }
}
/** Poids dans le résumé : les combats d'abord. */
const weight = (e: SeenEvent) => (e.k === 'deploy' ? 0.25 : e.k === 'move' ? (e.result === 'transfert' ? 0.4 : 1) : e.k === 'annule' ? 0 : detailMs(e) / 1000);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Place chaque événement dans le temps. Tout ce qui s'affiche se déduit du seul instant demandé : lecture, saut et vidéo donnent la même image. */
export class Timeline {
  shots: Shot[] = []; duration: number; /** début de chaque tour */ turns: number[] = [];
  constructor(public story: Story, public preset: Preset) {
    const ev = story.events, full = ev.reduce((a, e) => a + detailMs(e), 0) + story.first.length * TURN;
    const room = Math.min(SUMMARY - INTRO - OUTRO, full), total = ev.reduce((a, e) => a + weight(e), 0) + story.first.length * 0.5, unit = total ? room / total : 0;
    const busy = new Map<number, number>(); let t = INTRO, k = 0;
    ev.forEach((e, i) => {
      while (story.first[k] === i) { this.turns.push(t); t += preset === 'detail' ? TURN : unit * 0.5; k++; }
      const slot = preset === 'detail' ? detailMs(e) : weight(e) * unit, flies = e.k === 'move', hit = t + (flies ? slot * 0.58 : 0);
      let start = t, end = slot ? hit + clamp(slot * 0.8, 420, 900) : hit;
      if (flies && e.k === 'move') {
        // Dans un résumé dense, les flèches se chevauchent. Aucune ne part avant que son territoire soit prêt.
        start = Math.max(Math.min(t, hit - 260), busy.get(e.from!) ?? 0, INTRO * 0.5); busy.set(e.to, hit); busy.set(e.from!, hit);
      }
      this.shots.push({ start: Math.min(start, hit), hit, end }); t += slot;
    });
    while (this.turns.length < story.first.length) this.turns.push(t);
    this.duration = Math.round(Math.min(t + OUTRO, preset === 'resume' ? SUMMARY : Infinity));
  }
  /** Nombre d'événements résolus à l'instant `t`. */
  at(t: number): number { let a = 0, b = this.shots.length; while (a < b) { const m = (a + b) >> 1; if (this.shots[m].hit <= t) a = m + 1; else b = m; } return a; }
  /** Index du tour affiché. */
  turnAt(t: number): number { let k = 0; while (k + 1 < this.turns.length && this.turns[k + 1] <= t) k++; return k; }
  /** L'action à raconter à l'instant `t`, ou -1. */
  current(t: number): number {
    const n = this.at(t); for (const i of [n, n + 1]) if (this.shots[i] && this.shots[i].start <= t && this.shows(i)) return i;
    for (let i = n - 1; i >= 0 && t - this.shots[i].hit < 1500; i--) if (this.shows(i)) return i;
    return -1;
  }
  /** Cet événement vaut-il un arrêt ? */
  shows(i: number) { return detailMs(this.story.events[i]) > 0; }
  /** Où se placer pour lire le résultat de l'action `i` : juste après, pertes encore affichées. */
  rest(i: number) { const s = this.shots[i], next = this.shots[i + 1]?.hit ?? Infinity; return Math.min(s.hit + 140, Math.max(s.hit, next - 1)); }

  effects(t: number): Effect[] {
    const out: Effect[] = [], n = this.at(t), ev = this.story.events;
    // Un effet dure au plus 900 ms après l'impact, et une flèche part au plus 900 ms avant.
    let i = n; while (i > 0 && this.shots[i - 1].hit > t - 900) i--;
    for (; i < this.shots.length && this.shots[i].hit < t + 900; i++) {
      const s = this.shots[i], e = ev[i]; if (t < s.start || t >= s.end) continue;
      const u = t < s.hit ? 0 : (t - s.hit) / (s.end - s.hit);
      if (e.k === 'move') {
        const light = e.result === 'transfert';
        if (t < s.hit) { out.push({ k: 'tir', from: e.from!, to: e.to, who: e.p, n: e.n, u: (t - s.start) / (s.hit - s.start), light }); continue; }
        if (u < 0.35) out.push({ k: 'tir', from: e.from!, to: e.to, who: e.p, n: null, u: 1, light, alpha: 1 - u / 0.35 });
        if (light) continue;
        out.push({ k: 'eclat', t: e.to, who: e.result === 'echec' ? 'echec' : e.p, u });
        if (e.lostA) out.push({ k: 'texte', t: e.to, text: '−' + e.lostA, who: e.p, u, dx: -20 });
        if (e.lostD) out.push({ k: 'texte', t: e.to, text: '−' + e.lostD, who: e.def, u, dx: 20 });
      } else if (t < s.hit) continue;
      else if (e.k === 'deploy' || e.k === 'renait') { const at = e.t; if (at !== undefined) out.push({ k: 'eclat', t: at, who: e.p, u }, { k: 'texte', t: at, text: '+' + e.n, who: e.p, u, dx: 0 }); }
      else if (e.k === 'card') { for (const at of [e.t, e.t2]) if (at !== undefined) out.push({ k: 'eclat', t: at, who: e.type === 'bombe' ? 'echec' : e.p, u }); if (e.type === 'bombe' && e.n && e.t !== undefined) out.push({ k: 'texte', t: e.t, text: '−' + e.n, who: -1, u, dx: 0 }); if (e.type === 'appel') for (const [at, o] of e.patch) out.push({ k: 'eclat', t: at, who: o, u }, { k: 'texte', t: at, text: '+1', who: o, u, dx: 0 }); }
      else if (e.k === 'effet') for (const [at, o] of e.patch) { const boom = e.type === 'explosion' || e.type === 'poignard' || e.type === 'peste'; out.push({ k: 'eclat', t: at, who: boom ? 'echec' : o, u }); if (boom || e.type === 'repousse') out.push({ k: 'texte', t: at, text: boom ? '−1' : '+1', who: o, u, dx: 0 }); }
      else if (e.k === 'abandon') for (const [at] of e.patch) out.push({ k: 'eclat', t: at, who: -1, u });
      else if (e.k === 'tresor') for (const at of e.ts) out.push({ k: 'eclat', t: at, who: e.p, u });
      else if (e.k === 'leurre' || e.k === 'embuscade' || e.k === 'boum') out.push({ k: 'eclat', t: e.t, who: 'echec', u });
      else if (e.k === 'coffre') out.push({ k: 'eclat', t: e.hill, who: e.p, u });
      else if (e.k === 'demasque') this.story.state(n).owner.forEach((o, at) => { if (o === e.p) out.push({ k: 'eclat', t: at, who: e.p, u }); });
    }
    return out;
  }
  /** Longueur des barres d'armées : la moyenne des derniers instants, donc un mouvement doux et identique après un saut. */
  bars(t: number): number[] {
    const S = this.story, out = new Array<number>(S.count).fill(0); let n = this.at(t), to = t;
    for (const from = t - SMOOTH; to > from; n--) { const a = n > 0 ? Math.max(from, this.shots[n - 1].hit) : from; for (let p = 0; p < S.count; p++) out[p] += (S.armies(n, p) * (to - a)) / SMOOTH; to = a; if (n === 0) break; }
    return out;
  }
}
