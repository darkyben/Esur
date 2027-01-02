import { NEUTRAL, UNKNOWN, sitesOf, type MapDef } from '../engine/engine';
import type { Theme } from '../engine/protocol';
import { siteSprite } from './monuments';
import { NS, motion, s as svg } from './ui';

type Pt = [number, number]; type Leg = [Pt, Pt];
export interface Arrow { from: number; to: number; /** null : ordre possible, pas encore donné. */ n: number | null; kind: 'transfert' | 'attaque'; active?: boolean }
export interface Scene {
  owner: number[]; armies: (number | null)[]; me: number;
  added?: Map<number, number>; /** Effectif que les autres croient voir, sur mes territoires où j'ai posé un leurre. */ fake?: Map<number, number>; todo?: Set<number>; /** Territoires avec un coffre à prendre. */ creeps?: Set<number>; /** Bombes à retardement : tours avant l'explosion, celui-ci compris. */ fuses?: Map<number, number>; /** Territoires où siège une Reine des Fées. */ queens?: Set<number>; /** Territoires de la mission secrète. */ goals?: Set<number>; selected?: Set<number>; targets?: Set<number>; arrows?: Arrow[]; region?: number | null;
  /** Mode exploration : liens à montrer depuis ces territoires. */
  links?: Set<number>;
}
/** Un effet du replay, dessiné pour un avancement `u` de 0 à 1 : aucune horloge ici, un même instant donne toujours la même image. */
export type Effect =
  | { k: 'tir'; from: number; to: number; who: number; n: number | null; u: number; /** transfert : flèche plus claire */ light?: boolean; alpha?: number }
  | { k: 'texte'; t: number; text: string; who: number; u: number; dx: number }
  | { k: 'eclat'; t: number; who: number | 'echec'; u: number };
type RGB = [number, number, number];
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hex = (s: string): RGB => { const v = parseInt(s.trim().slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t)) as RGB;
const css = (c: RGB, a = 1) => (a === 1 ? `rgb(${c[0]},${c[1]},${c[2]})` : `rgba(${c[0]},${c[1]},${c[2]},${a})`);
const WHITE: RGB = [255, 255, 255], BLACK: RGB = [0, 0, 0];
const GOLD: RGB = [255, 211, 77];
const RED: RGB = [226, 38, 30], BLUE: RGB = [38, 116, 236];
/** Couleurs de zones, bien distinctes entre elles ; deux zones voisines n'ont jamais la même. */
const ZONES = ['#e0352b', '#18b52c', '#2f49e0', '#c81fd0', '#d8c400', '#12bcc4', '#f07d12', '#8a4be8', '#8fd61a', '#f0589c'].map(hex);
const calm = () => motion.calm;
interface Fx { t0: number; ms: number; draw: (c: CanvasRenderingContext2D, u: number) => void; done?: () => void }

/**
 * Carte sur canvas. Le fond (territoires, frontières) est dessiné une fois dans une image tampon ;
 * pendant un zoom ou un glissement, on ne fait que replacer cette image, d'où la fluidité même avec des centaines de régions.
 */
export class MapView {
  el = document.createElement('canvas');
  k = 1; x = 0; y = 0; min = 0.3;
  onTap: (t: number | null) => void = () => {};
  onRegion: (r: number) => void = () => {};
  /** Appui long, ou clic droit. */
  onHold: (t: number) => void = () => {};
  /** Après chaque image : l'interface posée sur la carte suit la caméra. */
  onFrame: () => void = () => {};
  /** Marges couvertes par l'interface, pour centrer dans la partie visible. */
  pad = { top: 90, bottom: 190, left: 0, right: 0 };
  scene: Scene | null = null;
  /** Effets du replay à l'instant affiché. */
  effects: Effect[] = [];
  /** Vue d'ensemble du replay : de loin, sans carrés de bonus, et les effectifs neutres ou nuls plus discrets, pour laisser voir flèches et combats. */
  quiet = false;
  /** Place d'un effectif à deux chiffres, en pixels : en dessous, deux nombres voisins se touchent. */
  private static readonly ROOM = [13, 11];
  private crowdOf?: { need: number; near: [number, number][][] };
  /** Pour chaque territoire, ses voisins à l'écran et le zoom à partir duquel leurs nombres se séparent ; `need` : zoom où 85 % des nombres sont seuls à leur place. */
  private get crowd() {
    if (this.crowdOf) return this.crowdOf; const T = this.map.territories, [w, h] = MapView.ROOM;
    const near = T.map((a, i) => T.flatMap((b, j): [number, number][] => (j === i ? [] : [[j, Math.min(w / Math.abs(a.x - b.x), h / Math.abs(a.y - b.y))]])).sort((p, q) => q[1] - p[1]).slice(0, 24));
    const own = near.map((n) => n[0]?.[1] ?? 0).sort((a, b) => a - b); return (this.crowdOf = { near, need: own[Math.ceil(own.length * 0.85) - 1] });
  }
  /** La carte entière, telle qu'elle tient à l'écran, laisse-t-elle lire les effectifs ? Alors la caméra n'a pas besoin de se rapprocher. */
  get readable() { const b = this.view(), [x0, y0, x1, y1] = this.map.bbox; return Math.min(b.w / (x1 - x0), b.h / (y1 - y0)) * 0.96 >= this.crowd.need; }
  /** Territoires neutres ou vides dont le nombre a la place de s'écrire, sans toucher celui d'un joueur. */
  private roomy(sc: Scene): Set<number> {
    const { near } = this.crowd, out = new Set<number>(), busy = (t: number) => sc.owner[t] >= 0 && sc.armies[t] !== 0;
    for (const zero of [false, true]) sc.owner.forEach((o, t) => { if (busy(t) || (o >= 0) !== zero) return; for (const [j, k] of near[t]) { if (k <= this.k) break; if (busy(j) || out.has(j)) return; } out.add(t); });
    return out;
  }
  private get overall() { return this.quiet && this.medR * this.k < 17; }

  private c: CanvasRenderingContext2D; private W = 0; private H = 0; private dpr = 1;
  private rings: number[][][]; private lod = new Map<number, { t: Path2D[]; z: Path2D[]; edge: Path2D[] }>(); private paths: Path2D[]; private box2: number[][]; private zonePath: Path2D[]; private zoneBox: number[][]; private zoneColor: RGB[]; private land = new Path2D();
  private base = document.createElement('canvas'); private bx = 0; private by = 0; private bk = 0; private baseOk = false; private idle = 0;
  private sea = document.createElement('canvas'); private seaBox = [0, 0, 1, 1];
  private raf = 0; private anim = 0; private userMoved = false; private fxs: Fx[] = []; private medR: number; /** Écart serré entre deux monuments. */ private siteGap: number;
  private pc: RGB[]; private col: Record<'sea' | 'shelf' | 'shelf2' | 'land' | 'fog' | 'panel' | 'accent', RGB>; private font: string;
  private sprites = new Map<string, HTMLCanvasElement>(); private since = 0; private shown = ''; private zoneSince = 0; private ro?: ResizeObserver;

  /** `fixed` : taille imposée et aucun geste, pour dessiner la carte ailleurs qu'à l'écran (voir `shot`). */
  constructor(private root: HTMLElement, private map: MapDef, private theme: Theme, private fixed?: { w: number; h: number; scale: number }) {
    const st = getComputedStyle(document.documentElement), v = (n: string) => hex(st.getPropertyValue('--' + n));
    this.pc = this.players();
    this.col = { sea: v('sea'), shelf: v('shelf'), shelf2: v('shelf2'), land: v('land'), fog: v('fog-a'), panel: v('panel'), accent: v('accent') };
    this.font = st.getPropertyValue('--body');
    const T = map.territories;
    this.paths = T.map((t) => new Path2D(t.d));
    const nums = (d: string) => (d ?? '').split('M').slice(1).map((r) => (r.match(/-?\d+(\.\d+)?/g) ?? []).map(Number));
    this.rings = T.map((t) => nums(t.d)); this.edges = map.regions.map((r) => nums(r.d));
    this.box2 = this.rings.map((rs) => { const b = [Infinity, Infinity, -Infinity, -Infinity]; for (const n of rs) for (let i = 0; i < n.length; i += 2) { b[0] = Math.min(b[0], n[i]); b[1] = Math.min(b[1], n[i + 1]); b[2] = Math.max(b[2], n[i]); b[3] = Math.max(b[3], n[i + 1]); } return b; });
    this.paths.forEach((p) => this.land.addPath(p));
    this.zonePath = map.regions.map((r) => { const p = new Path2D(); r.members.forEach((t) => p.addPath(this.paths[t])); return p; });
    this.zoneBox = map.regions.map((r) => r.members.reduce((b, t) => { const q = this.box2[t]; return [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[2]), Math.max(b[3], q[3])]; }, [Infinity, Infinity, -Infinity, -Infinity]));
    this.zoneColor = this.colorZones();
    const P = sitesOf(map).map((t) => T[t]), gaps = P.map((p) => Math.min(...P.map((q) => (q === p ? Infinity : Math.hypot(p.x - q.x, p.y - q.y))))).sort((a, b) => a - b); this.siteGap = gaps[gaps.length >> 2] ?? Infinity;
    this.medR = T.map((t) => t.r).sort((a, b) => a - b)[T.length >> 1];
    this.el.className = 'map'; this.el.setAttribute('role', 'application'); this.el.setAttribute('aria-label', 'Carte : ' + map.name);
    this.c = this.el.getContext('2d', { alpha: false })!;
    this.drawSea(); if (fixed) { this.mg = 0; this.resize(); return; }
    root.append(this.el); this.bind();
    this.ro = new ResizeObserver(() => { this.resize(); if (!this.userMoved) this.fit(false); else this.dirty(); }); this.ro.observe(root); this.resize();
    document.fonts?.ready.then(() => { this.sprites.clear(); this.dirty(); });
  }
  destroy() { cancelAnimationFrame(this.raf); cancelAnimationFrame(this.anim); clearTimeout(this.idle); this.ro?.disconnect(); this.fxs.splice(0).forEach((f) => f.done?.()); }
  private players() { const st = getComputedStyle(document.documentElement); return [0, 1, 2, 3, 4].map((i) => hex(st.getPropertyValue('--p' + i))); }
  /** Un joueur a changé de couleur en cours de partie. */
  recolor() { const pc = this.players(); if (String(pc) === String(this.pc)) return; this.pc = pc; this.sprites.clear(); this.baseOk = false; this.dirty(); }
  /** Couleur d'une zone, pour l'interface autour de la carte. */
  colorOf(r: number) { return css(this.zoneColor[r]); }

  private edges: number[][][];
  /**
   * Contours allégés selon le zoom. Les points sont posés sur une grille d'environ un pixel :
   * deux régions voisines simplifient leur frontière commune de la même façon, sans trou entre elles.
   */
  private detail(scale: number) {
    const lvl = clamp(Math.ceil(Math.log2(scale)), -4, 4); let L = this.lod.get(lvl); if (L) return L;
    const g = 1.1 / 2 ** lvl, slim = (rs: number[][], min: number) => { const p = new Path2D(); for (const r of rs) { const out: number[] = []; let lx = NaN, ly = NaN; for (let i = 0; i < r.length; i += 2) { const x = Math.round(r[i] / g), y = Math.round(r[i + 1] / g); if (x !== lx || y !== ly) { out.push(x * g, y * g); lx = x; ly = y; } } if (out.length < min * 2) continue; p.moveTo(out[0], out[1]); for (let i = 2; i < out.length; i += 2) p.lineTo(out[i], out[i + 1]); p.closePath(); } return p; };
    const t = this.rings.map((r) => slim(r, 3)), z = this.map.regions.map((r) => { const p = new Path2D(); r.members.forEach((i) => p.addPath(t[i])); return p; });
    this.lod.set(lvl, L = { t, z, edge: this.edges.map((r) => slim(r, 3)) }); return L;
  }

  private colorZones(): RGB[] {
    const m = this.map, out: (RGB | null)[] = m.regions.map((r) => (r.color ? hex(r.color) : null)), use = ZONES.map(() => 0);
    const dist = (a: RGB, b: RGB) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    m.regions.forEach((r, i) => {
      if (out[i]) return;
      const near = new Set(r.members.flatMap((t) => m.territories[t].adj.map((a) => m.territories[a].region)));
      let best = 0, bs = -Infinity;
      ZONES.forEach((c, k) => { const s = Math.min(260, ...[...near].flatMap((q) => (q !== i && out[q] ? [dist(out[q]!, c)] : []))) - use[k] * 45; if (s > bs) { bs = s; best = k; } });
      out[i] = ZONES[best]; use[best]++;
    });
    return out as RGB[];
  }

  // ---------- Gestes ----------
  private bind() {
    const pts = new Map<number, { x: number; y: number }>(), el = this.el;
    let moved = 0, lastTap = 0, dist = 0, vx = 0, vy = 0, lastMove = 0;
    const pos = (e: PointerEvent | WheelEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    let holding = 0; const still = () => clearTimeout(holding);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    el.addEventListener('pointerdown', (e) => {
      if (e.button === 2) { const p = pos(e), t = this.hit(p.x, p.y).t; if (t !== null) this.onHold(t); return; }
      still(); if (!pts.size) { const p = pos(e); holding = window.setTimeout(() => { const t = pts.size === 1 && moved <= 8 ? this.hit(p.x, p.y).t : null; if (t === null) return; moved = 1e9; navigator.vibrate?.(12); this.onHold(t); }, 420); }
      cancelAnimationFrame(this.anim); el.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
      if (pts.size === 1) { moved = 0; vx = vy = 0; } else { moved = 99; const [a, b] = [...pts.values()]; dist = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    el.addEventListener('pointermove', (e) => {
      const o = pts.get(e.pointerId); if (!o) return; const p = pos(e); this.inputAt = performance.now();
      if (pts.size === 1) {
        moved += Math.hypot(p.x - o.x, p.y - o.y);
        if (moved > 8) { still(); this.userMoved = true; vx = vx * 0.4 + (p.x - o.x) * 0.6; vy = vy * 0.4 + (p.y - o.y) * 0.6; lastMove = e.timeStamp; this.x += p.x - o.x; this.y += p.y - o.y; this.dirty(); }
        pts.set(e.pointerId, p);
      } else {
        const [a0, b0] = [...pts.values()]; pts.set(e.pointerId, p);
        const [a, b] = [...pts.values()], cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
        this.x += cx - (a0.x + b0.x) / 2; this.y += cy - (a0.y + b0.y) / 2; this.userMoved = true; this.zoomAt(cx, cy, d / (dist || d)); dist = d;
      }
    });
    const up = (e: PointerEvent) => {
      still();
      if (!pts.delete(e.pointerId) || e.type === 'pointercancel' || pts.size) return;
      if (moved <= 8) {
        const p = pos(e), dbl = e.timeStamp - lastTap < 280; lastTap = e.timeStamp;
        const hit = this.hit(p.x, p.y);
        if (hit.region !== undefined) return this.onRegion(hit.region);
        if (dbl && hit.t === null) { this.userMoved = true; return this.zoomTo(p.x, p.y, 1.8); }
        this.onTap(hit.t);
      } else if (moved < 1e9 && e.timeStamp - lastMove < 60 && Math.hypot(vx, vy) > 3 && !calm()) {
        const glide = () => { vx *= 0.93; vy *= 0.93; this.x += vx; this.y += vy; this.dirty(); if (Math.hypot(vx, vy) > 0.4) this.anim = requestAnimationFrame(glide); };
        glide();
      }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { this.inputAt = performance.now(); e.preventDefault(); cancelAnimationFrame(this.anim); this.userMoved = true; const p = pos(e), d = e.deltaY * (e.deltaMode === 1 ? 30 : 1); this.zoomAt(p.x, p.y, Math.exp(-clamp(d, -240, 240) * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  }
  private hit(px: number, py: number): { t: number | null; region?: number } {
    const T = this.map.territories, s = this.badgeSize() / 2 + 5, touch = matchMedia('(pointer: coarse)').matches;
    // Une flèche se touche aussi : sa pointe désigne la cible.
    if (this.scene?.targets) for (const a of this.scene.arrows ?? []) for (const l of this.legsAt(a.from, a.to)) { const g = this.arrowGeo(l); if (Math.hypot(g.tip[0] - px, g.tip[1] - py) < g.w * 1.3) return { t: a.to }; }
    const shown = this.shownBadges(this.badgeSize()), r = this.map.regions.findIndex((q, i) => (shown.has(i) || this.scene?.region === i) && Math.abs(q.x * this.k + this.x - px) < s && Math.abs(q.y * this.k + this.y - py) < s);
    // Une cible possible sous le doigt passe avant un carré de bonus voisin.
    const aim = this.scene?.targets && [...this.scene.targets].find((t) => { const [x, y] = this.at(t); return Math.hypot(x - px, y - py) < this.tokenSize() * 1.2; });
    if (aim !== undefined) return { t: aim };
    if (r >= 0) return { t: null, region: r };
    const mx = (px - this.x) / this.k, my = (py - this.y) / this.k;
    this.c.save(); this.c.setTransform(1, 0, 0, 1, 0, 0);
    let t = this.paths.findIndex((p, i) => { const b = this.box2[i]; return mx >= b[0] && mx <= b[2] && my >= b[1] && my <= b[3] && this.c.isPointInPath(p, mx, my); });
    this.c.restore();
    if (t < 0) { let bd = touch ? 30 : 18; T.forEach((d, i) => { const q = Math.hypot(d.x * this.k + this.x - px, d.y * this.k + this.y - py); if (q < bd) { bd = q; t = i; } }); }
    return { t: t < 0 ? null : t };
  }
  private maxK() { return Math.max(3, 46 / this.medR); }
  private zoomAt(px: number, py: number, f: number) { const k = clamp(this.k * f, this.min * 0.8, this.maxK()), r = k / this.k; this.x = px - (px - this.x) * r; this.y = py - (py - this.y) * r; this.k = k; this.dirty(); }
  private zoomTo(px: number, py: number, f: number) { const k = clamp(this.k * f, this.min * 0.8, this.maxK()), r = k / this.k; this.glideTo(px - (px - this.x) * r, py - (py - this.y) * r, k); }
  /** Cadrage courant, pour le retrouver après un rechargement. */
  get spot() { return { x: this.x, y: this.y, k: this.k }; }
  place(c: { x: number; y: number; k: number }) { this.userMoved = true; cancelAnimationFrame(this.anim); Object.assign(this, { x: c.x, y: c.y, k: c.k }); this.dirty(); }
  zoomBy(f: number) { this.userMoved = true; const b = this.view(); this.zoomTo(b.x + b.w / 2, b.y + b.h / 2, f); }
  private glideTo(x: number, y: number, k: number, ms = 320) {
    cancelAnimationFrame(this.anim);
    if (calm()) { this.x = x; this.y = y; this.k = k; return this.dirty(); }
    // Le point au centre de l'écran suit une ligne droite : pas d'embardée quand le zoom change.
    const w = this.W / 2, h = this.H / 2, a = { x: (w - this.x) / this.k, y: (h - this.y) / this.k, k: this.k }, b = { x: (w - x) / k, y: (h - y) / k }, t0 = performance.now();
    const f = (t: number) => { const u = clamp((t - t0) / ms, 0, 1), e = 1 - (1 - u) ** 3; this.k = a.k * (k / a.k) ** e; this.x = w - (a.x + (b.x - a.x) * e) * this.k; this.y = h - (a.y + (b.y - a.y) * e) * this.k; this.dirty(); if (u < 1) this.anim = requestAnimationFrame(f); };
    this.anim = requestAnimationFrame(f);
  }
  /** Décale la carte en douceur, par exemple pour faire de la place à une bulle. */
  nudge(dx: number, dy: number) { this.userMoved = true; this.glideTo(this.x + dx, this.y + dy, this.k, 240); }
  /** Silhouette d'un territoire, pour l'interface. */
  thumb(t: number): SVGElement {
    const b = this.box2[t], m = Math.max(b[2] - b[0], b[3] - b[1]) * 0.07, o = this.scene!.owner[t];
    const el = svg('svg', { viewBox: `${b[0] - m} ${b[1] - m} ${b[2] - b[0] + 2 * m} ${b[3] - b[1] + 2 * m}`, class: 'thumb', 'aria-hidden': 'true', xmlns: NS });
    el.append(svg('path', { d: this.map.territories[t].d, fill: css(this.fillOf(t)), stroke: css(o >= 0 ? mix(this.pc[o], WHITE, 0.5) : this.zoneColor[this.map.territories[t].region]), 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke' })); return el;
  }
  private view() { const p = this.pad; return { x: p.left, y: p.top, w: Math.max(80, this.W - p.left - p.right), h: Math.max(80, this.H - p.top - p.bottom) }; }
  /** Cadre des territoires (ou toute la carte). */
  fit(animate = true, ids?: number[], floor = 0) {
    const b = this.view(); let [x0, y0, x1, y1] = this.map.bbox;
    this.min = Math.min(b.w / (x1 - x0), b.h / (y1 - y0)) * 0.96;
    if (ids?.length) {
      const m = this.medR * 3.4, T = ids.map((i) => this.map.territories[i]);
      x0 = Math.min(...T.map((t) => t.x)) - m; x1 = Math.max(...T.map((t) => t.x)) + m; y0 = Math.min(...T.map((t) => t.y)) - m; y1 = Math.max(...T.map((t) => t.y)) + m;
    }
    const k = Math.max(floor / this.medR, Math.min(b.w / (x1 - x0), b.h / (y1 - y0), 42 / this.medR) * 0.96);
    let cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    // Territoires trop dispersés pour ce zoom : leur milieu peut tomber en pleine mer. On se place alors sur le plus proche.
    if (ids?.length && !ids.some((i) => { const t = this.map.territories[i]; return Math.abs(t.x - cx) * k < b.w / 2 - 26 && Math.abs(t.y - cy) * k < b.h / 2 - 26; })) {
      const d = (i: number) => Math.hypot(this.map.territories[i].x - cx, this.map.territories[i].y - cy), n = this.map.territories[ids.reduce((p, i) => (d(i) < d(p) ? i : p))]; cx = n.x; cy = n.y;
    }
    const x = b.x + b.w / 2 - cx * k, y = b.y + b.h / 2 - cy * k;
    this.userMoved = !!ids?.length;
    if (animate) this.glideTo(x, y, k); else { this.x = x; this.y = y; this.k = k; this.dirty(); }
  }
  /** Centre un territoire, en zoomant si besoin pour qu'il soit confortable à lire. */
  center(t: number, zoom = true) {
    const b = this.view(), T = this.map.territories[t], k = zoom ? Math.max(this.k, 30 / this.medR) : this.k; this.userMoved = true;
    this.glideTo(b.x + b.w / 2 - T.x * k, b.y + b.h / 2 - T.y * k, k);
  }
  /** Cadre une action (une ou deux régions) d'assez près pour la suivre, même sur un petit écran. */
  frameOn(ids: number[], ms: number) {
    const b = this.view(), T = ids.map((i) => this.map.territories[i]), xs = T.map((t) => t.x), ys = T.map((t) => t.y), m = this.medR * 2.6;
    const k = Math.min(b.w / (Math.max(...xs) - Math.min(...xs) + m), b.h / (Math.max(...ys) - Math.min(...ys) + m), 27 / this.medR);
    this.userMoved = true; this.glideTo(b.x + b.w / 2 - ((Math.min(...xs) + Math.max(...xs)) / 2) * k, b.y + b.h / 2 - ((Math.min(...ys) + Math.max(...ys)) / 2) * k, k, ms);
  }
  inView(t: number) { const b = this.view(), [x, y] = this.at(t); return x > b.x + 26 && x < b.x + b.w - 26 && y > b.y + 26 && y < b.y + b.h - 26; }
  /** Position à l'écran du centre d'un territoire. */
  at(t: number): [number, number] { const T = this.map.territories[t]; return [T.x * this.k + this.x, T.y * this.k + this.y]; }

  // ---------- Fond ----------
  private resize() {
    const f = this.fixed; this.W = f?.w ?? this.root.clientWidth; this.H = f?.h ?? this.root.clientHeight;
    this.dpr = f?.scale ?? Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.5e6 / Math.max(1, this.W * this.H)));
    this.el.width = Math.round(this.W * this.dpr); this.el.height = Math.round(this.H * this.dpr); this.sprites.clear(); this.baseOk = false;
  }
  /** Mer et hauts-fonds : une seule petite image, étirée ensuite. */
  private drawSea() {
    const [x0, y0, x1, y1] = this.map.bbox, m = Math.max(x1 - x0, y1 - y0) * 0.08, w = x1 - x0 + 2 * m, h = y1 - y0 + 2 * m, s = 1100 / Math.max(w, h);
    this.seaBox = [x0 - m, y0 - m, w, h]; this.sea.width = Math.ceil(w * s); this.sea.height = Math.ceil(h * s);
    const c = this.sea.getContext('2d')!; c.setTransform(s, 0, 0, s, -(x0 - m) * s, -(y0 - m) * s); c.lineJoin = 'round';
    c.strokeStyle = css(this.col.shelf2); c.lineWidth = m * 0.42; c.stroke(this.land); c.strokeStyle = css(this.col.shelf); c.lineWidth = m * 0.18; c.stroke(this.land); c.fillStyle = css(this.col.shelf); c.fill(this.land);
  }
  private fillOf(t: number): RGB {
    const sc = this.scene!, o = sc.owner[t];
    if (o === UNKNOWN) return this.col.fog;
    if (o === NEUTRAL) return this.col.land;
    return o === sc.me ? this.pc[o] : mix(this.pc[o], this.col.sea, 0.2);
  }
  /** `only` : ne repeint que ces territoires, qui viennent de changer de main. */
  private paint(b: HTMLCanvasElement, K: number, ox: number, oy: number, k: number, only?: number[]) {
    const w = b.width, h = b.height, c = b.getContext('2d', { alpha: false })!, D = this.detail(K);
    const zone = only?.map((t) => { const q = this.box2[t]; return [Math.floor(q[0] * K + ox) - 3, Math.floor(q[1] * K + oy) - 3, Math.ceil(q[2] * K + ox) + 3, Math.ceil(q[3] * K + oy) + 3]; });
    c.setTransform(1, 0, 0, 1, 0, 0); c.save(); if (zone) { c.beginPath(); for (const [x0, y0, x1, y1] of zone) c.rect(x0, y0, x1 - x0, y1 - y0); c.clip(); } c.fillStyle = css(this.col.sea); c.fillRect(0, 0, w, h);
    c.setTransform(K, 0, 0, K, ox, oy); c.drawImage(this.sea, this.seaBox[0], this.seaBox[1], this.seaBox[2], this.seaBox[3]);
    const vis = (q: number[]) => q[2] * K + ox > 0 && q[0] * K + ox < w && q[3] * K + oy > 0 && q[1] * K + oy < h && (!zone || zone.some((z) => q[2] * K + ox > z[0] && q[0] * K + ox < z[2] && q[3] * K + oy > z[1] && q[1] * K + oy < z[3]));
    // Liaisons par mer : de centre à centre, sous les terres, donc visibles seulement sur l'eau.
    const T = this.map.territories; c.lineWidth = 2 / k; c.strokeStyle = '#f6e64b'; c.setLineDash([5 / k, 5 / k]); c.beginPath();
    if (!this.map.bridges) for (const [a, b] of this.map.seaLinks) for (const [p, q] of this.legs(a, b)) { c.moveTo(...p); c.lineTo(...q); } c.stroke(); c.setLineDash([]);
    D.t.forEach((p, t) => { if (vis(this.box2[t])) { c.fillStyle = css(this.fillOf(t)); c.fill(p); } });
    // Frontières à la couleur de la zone, dessinées à l'intérieur de celle-ci : deux zones voisines montrent chacune la leur.
    const lw = clamp(this.medR * k * 0.045, 0.8, 1.6) / k; c.lineJoin = 'round';
    this.map.regions.forEach((r, i) => {
      if (!vis(this.zoneBox[i])) return;
      const z = css(this.zoneColor[i]), inner = new Path2D(); for (const t of r.members) if (vis(this.box2[t])) inner.addPath(D.t[t]);
      c.save(); c.clip(D.z[i]);
      c.strokeStyle = z; c.lineWidth = lw; c.stroke(inner);
      c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = lw * 5; c.stroke(D.edge[i]); c.strokeStyle = z; c.lineWidth = lw * 3.2; c.stroke(D.edge[i]);
      c.restore();
    });
    if (this.map.bridges) { // ponts : bord sombre, tablier clair
      const road = new Path2D(), u = Math.max(9, 4 / k); for (const [x0, y0, x1, y1] of this.map.bridges) { road.moveTo(x0, y0); road.lineTo(x1, y1); }
      c.lineCap = 'butt'; c.strokeStyle = '#2b1c0c'; c.lineWidth = u * 1.5; c.stroke(road); c.strokeStyle = '#e9c98b'; c.lineWidth = u; c.stroke(road);
    }
    c.restore();
  }
  /** Marge dessinée autour de l'écran, pour glisser sans redessiner. */
  private mg = 0.3;
  private drawBase() {
    const mg = this.mg, w = Math.ceil(this.el.width * (1 + 2 * mg)), h = Math.ceil(this.el.height * (1 + 2 * mg)), b = this.base;
    if (b.width !== w || b.height !== h) { b.width = w; b.height = h; }
    this.paint(b, this.k * this.dpr, this.x * this.dpr + this.el.width * mg, this.y * this.dpr + this.el.height * mg, this.k);
    this.bk = this.k; this.bx = this.x; this.by = this.y; this.baseOk = true;
  }
  /** Carte entière en petit : comble les bords pendant un geste rapide, sans rien redessiner. */
  private mini = document.createElement('canvas'); private miniOk = false;
  private drawMini() {
    const [x, y, w, h] = this.seaBox, s = 1000 / Math.max(w, h); this.mini.width = Math.ceil(w * s); this.mini.height = Math.ceil(h * s);
    this.paint(this.mini, s, -x * s, -y * s, s); this.miniOk = true;
  }
  /** Quelques territoires ont changé de main : on ne repeint qu'eux dans les images gardées. Faux s'il faut tout refaire. */
  private patchBase(sc: Scene): boolean {
    const old = this.scene; if (!old || !this.baseOk || old.me !== sc.me || old.owner.length !== sc.owner.length) return false;
    const diff = sc.owner.flatMap((o, t) => (o !== old.owner[t] ? [t] : [])); if (diff.length > 16) return false;
    this.scene = sc; const d = this.dpr, [x, y] = this.seaBox, s = 1000 / Math.max(this.seaBox[2], this.seaBox[3]);
    if (diff.length) { this.paint(this.base, this.bk * d, this.bx * d + this.el.width * this.mg, this.by * d + this.el.height * this.mg, this.bk, diff); if (this.miniOk) this.paint(this.mini, s, -x * s, -y * s, s, diff); }
    return true;
  }
  /** Redessine net une fois le geste fini. */
  private settle() {
    if (this.fixed) return;
    // Les images d'une animation sans mouvement de caméra ne doivent pas repousser l'échéance.
    const cam = this.k + '|' + this.x + '|' + this.y; if (cam === this.settling) return; this.settling = cam;
    clearTimeout(this.idle); const again = () => { const wait = this.inputAt + 130 - performance.now(); if (wait > 0) { this.idle = window.setTimeout(again, wait); return; } this.settling = ''; if (this.k !== this.bk || this.x !== this.bx || this.y !== this.by) { this.baseOk = false; this.dirty(); } if (!this.miniOk) window.setTimeout(() => { if (!this.miniOk && this.scene) this.drawMini(); }, 80); }; this.idle = window.setTimeout(again, 130);
  }
  private settling = ''; private inputAt = 0;

  // ---------- Image ----------
  private dirty() { if (!this.raf && !this.fixed) this.raf = requestAnimationFrame(this.frame); }
  private frame = (now: number) => {
    this.raf = 0; const sc = this.scene; if (!sc || !this.W) return;
    const mg = this.mg, r = this.k / this.bk, left = this.x - (this.bx + this.W * mg) * r, top = this.y - (this.by + this.H * mg) * r, w = this.W * (1 + 2 * mg) * r, h = this.H * (1 + 2 * mg) * r;
    let L = left, Tp = top, R = r; const c = this.c;
    if (!this.baseOk) { this.drawBase(); R = 1; L = -this.W * mg; Tp = -this.H * mg; if (!this.miniOk) this.settle(); }
    else if (r !== 1 || L > 0 || Tp > 0 || left + w < this.W || top + h < this.H) this.settle();
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1;
    if (R !== 1 || L > 0 || Tp > 0 || L + w < this.W || Tp + h < this.H) {
      c.fillStyle = css(this.col.sea); c.fillRect(0, 0, this.el.width, this.el.height);
      if (this.miniOk) { const q = this.k * this.dpr, [x, y, W, H] = this.seaBox; c.drawImage(this.mini, x * q + this.x * this.dpr, y * q + this.y * this.dpr, W * q, H * q); }
    }
    c.drawImage(this.base, L * this.dpr, Tp * this.dpr, this.base.width * R, this.base.height * R);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const again = this.overlay(c, sc, now);
    if (again || this.fxs.length) this.dirty();
    this.onFrame();
  };
  private world(c: CanvasRenderingContext2D, f: () => void) { c.save(); c.translate(this.x, this.y); c.scale(this.k, this.k); f(); c.restore(); }
  private on(x: number, y: number, m = 40) { return x > -m && x < this.W + m && y > -m && y < this.H + m; }

  /** Tout ce qui garde une taille constante à l'écran, ou qui bouge. Renvoie vrai si une animation continue. */
  private overlay(c: CanvasRenderingContext2D, sc: Scene, now: number): boolean {
    const T = this.map.territories; let live = false; c.lineJoin = 'round'; c.lineCap = 'round';
    if (sc.targets) { // le reste de la carte s'efface derrière les possibilités
      c.fillStyle = css(this.col.sea, 0.42); c.save(); const p = new Path2D(); p.rect(-1e5, -1e5, 2e5, 2e5); [...sc.targets, ...(sc.selected ?? [])].forEach((t) => p.addPath(this.paths[t])); c.translate(this.x, this.y); c.scale(this.k, this.k); c.fill(p, 'evenodd'); c.restore();
    }
    if (sc.region !== null && sc.region !== undefined) { // zone touchée : elle respire
      const u = calm() ? 0.5 : (1 + Math.sin((now - this.zoneSince) / 190 - 1.5)) / 2, z = this.zoneColor[sc.region]; live = !calm();
      this.world(c, () => { const o = new Path2D(); o.rect(-1e5, -1e5, 2e5, 2e5); o.addPath(this.zonePath[sc.region!]); c.fillStyle = css(this.col.sea, 0.45); c.fill(o, 'evenodd');
        c.fillStyle = css(mix(z, WHITE, 0.25), 0.25 + 0.5 * u); c.fill(this.zonePath[sc.region!]); c.strokeStyle = css(mix(z, WHITE, 0.55 + 0.4 * u)); c.lineWidth = (2 + 3 * u) / this.k; c.stroke(this.detail(this.k).edge[sc.region!]); });
    }
    this.fxs = this.fxs.filter((f) => { if (now - f.t0 < f.ms) return true; f.done?.(); return false; });
    this.world(c, () => {
      for (const t of sc.targets ?? []) { c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 1.2 / this.k; c.stroke(this.paths[t]); }
      for (const t of sc.selected ?? []) { c.strokeStyle = '#000'; c.lineWidth = 4 / this.k; c.stroke(this.paths[t]); c.strokeStyle = '#fff'; c.lineWidth = 2 / this.k; c.stroke(this.paths[t]); }
    });
    const grow = calm() ? 1 : clamp((now - this.since) / 240, 0, 1); if (grow < 1) live = true;
    if (sc.links?.size) {
      const done = new Set<string>(); c.lineWidth = 3;
      for (const a of sc.links) for (const b of T[a].adj) { const key = a < b ? a + '-' + b : b + '-' + a; if (done.has(key)) continue; done.add(key); const q = 1 - (1 - grow) ** 3;
        c.beginPath(); for (const [A, B] of this.legsAt(a, b)) { c.moveTo(...A); c.lineTo(A[0] + (B[0] - A[0]) * q, A[1] + (B[1] - A[1]) * q); }
        c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 7; c.stroke(); c.strokeStyle = '#ffe95e'; c.lineWidth = 3.4; c.stroke(); }
    }
    this.hills(c, sc); this.badges(c, sc); this.marks(c, sc);
    const arrows = [...(sc.arrows ?? [])].sort((a, b) => +!!a.active - +!!b.active);
    // Les ordres possibles jaillissent de la région l'un après l'autre.
    let rank = 0; const age = now - this.since;
    for (const a of arrows) { const u = a.n !== null || calm() ? 1 : clamp((age - rank++ * 40) / 380, 0, 1); if (u < 1) live = true; this.arrow(c, a.from, a.to, a.kind === 'attaque' ? RED : BLUE, u, a.n === null ? 0.92 : 1, !!a.active, a.n === null); }
    // Jetons
    const s = this.tokenSize(), far = this.medR * this.k < 9 && this.k < this.crowd.need, room = this.overall ? this.roomy(sc) : null; // de très loin, les effectifs neutres se marcheraient dessus
    this.sites(c, sc, s, far, room);
    for (let t = 0; t < T.length; t++) {
      const [x, y] = this.at(t); if (!this.on(x, y)) continue; const o = sc.owner[t], a = sc.armies[t];
      if (o === UNKNOWN && sc.creeps?.has(t)) this.chest(c, x, y, clamp(s * 0.95, 7, 13)); // connu, même dans le brouillard
      if (o === UNKNOWN || (o === NEUTRAL && a === null)) continue;
      const loot = sc.creeps?.has(t); if (loot) this.chest(c, x, y - (far ? 0 : s * 1.55), clamp(s * 0.95, 7, 13));
      if (room ? (o === NEUTRAL || a === 0) && !room.has(t) : o === NEUTRAL && far && !sc.targets?.has(t)) continue;
      const txt = a === null ? '?' : String(a), spr = this.sprite(o === NEUTRAL ? 'n' : (o === sc.me ? 'm' : 'e') + o, txt, s), dim = (sc.targets && !sc.targets.has(t) && !sc.selected?.has(t)) || (sc.region != null && T[t].region !== sc.region);
      if (sc.todo?.has(t)) { c.beginPath(); c.arc(x, y, s * 1.42, 0, 7); c.setLineDash([s * 0.42, s * 0.32]); c.lineDashOffset = calm() ? 0 : -now / 60; c.lineWidth = 2.2; c.strokeStyle = '#fff'; c.stroke(); c.setLineDash([]); if (!calm()) live = true; }
      c.globalAlpha = dim ? 0.6 : !room ? 1 : a === 0 ? 0.45 : o === NEUTRAL ? 0.8 : 1; c.drawImage(spr, x - spr.width / 2 / this.dpr, y - spr.height / 2 / this.dpr, spr.width / this.dpr, spr.height / this.dpr); c.globalAlpha = 1;
      const add = sc.added?.get(t); if (add) this.text(c, '+' + add, x + s * 1.5, y - s * 0.95, Math.max(12, s * 0.95), '#9dff7a');
      const lie = sc.fake?.get(t); if (lie !== undefined && !far) this.text(c, `vu ${lie}`, x, y + s * 1.75, Math.max(11, s * 0.8), '#d9a8ff');
    }
    for (const t of sc.queens ?? []) { const [x, y] = this.at(t); if (this.on(x, y)) this.crown(c, x, y - s * 1.12, clamp(s * 0.85, 8, 13)); }
    for (const [t, left] of sc.fuses ?? []) { const [x, y] = this.at(t), o = sc.owner[t], lone = o === UNKNOWN || (o === NEUTRAL && (far || sc.armies[t] === null)); if (this.on(x, y)) this.fuse(c, x - (lone ? 0 : s * 1.45), y - (lone ? 0 : s * 0.9), clamp(s * 0.8, 8, 12), left); }
    for (const a of arrows) if (a.n !== null) this.plate(c, a, !!a.active);
    for (const f of this.fxs) f.draw(c, clamp((now - f.t0) / f.ms, 0, 1));
    for (const e of this.effects) this.drawEffect(c, e);
    return live;
  }
  private tokenSize() { return clamp(this.medR * this.k * 0.52, 7.5, 17); }
  private badgeSize() { return clamp(this.medR * this.k, 14, 21); }
  private text(c: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string) { c.font = `700 ${size}px ${this.font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = Math.max(2.5, size * 0.24); c.strokeStyle = 'rgba(0,0,0,.8)'; c.strokeText(s, x, y); c.fillStyle = color; c.fillText(s, x, y); }

  /** Jeton d'effectif, gardé en image : des centaines par image d'animation ne coûtent presque rien. */
  private sprite(kind: string, txt: string, s: number): HTMLCanvasElement {
    const q = Math.round(s * 2) / 2, key = kind + '|' + txt + '|' + q; let e = this.sprites.get(key); if (e) return e;
    if (this.sprites.size > 900) this.sprites.clear();
    const d = this.dpr, R = q * 1.5 + 3; e = document.createElement('canvas'); e.width = e.height = Math.ceil(R * 2 * d);
    const c = e.getContext('2d')!; c.scale(d, d); c.translate(e.width / 2 / d, e.height / 2 / d); c.lineJoin = 'round';
    const p = kind === 'n' ? null : this.pc[+kind[1]], mine = kind[0] === 'm';
    if (p && q > 8 && this.theme === 'fantastique') { // écu émaillé, cerclé d'or pour toi et de fer pour les autres
      const u = q / 13, ecu = (g: number) => { c.beginPath(); c.moveTo(-g * u, -g * 0.84 * u); c.quadraticCurveTo(-g * 0.4 * u, -g * 0.86 * u, 0, -g * 1.14 * u); c.quadraticCurveTo(g * 0.4 * u, -g * 0.86 * u, g * u, -g * 0.84 * u); c.lineTo(g * u, g * 0.2 * u); c.quadraticCurveTo(g * 0.9 * u, g * 0.86 * u, 0, g * 1.24 * u); c.quadraticCurveTo(-g * 0.9 * u, g * 0.86 * u, -g * u, g * 0.2 * u); c.closePath(); };
      const deg = (a: string, b: string) => { const g = c.createLinearGradient(-9 * u, -14 * u, 7 * u, 15 * u); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
      ecu(14.2); c.fillStyle = '#0d0c0c'; c.fill(); ecu(13.2); c.fillStyle = mine ? deg('#ffeab0', '#b07d24') : deg('#b4b8be', '#53565c'); c.fill();
      ecu(10.6); c.fillStyle = 'rgba(0,0,0,.6)'; c.fill(); ecu(9.9); c.fillStyle = deg(css(mix(p, mine ? WHITE : BLACK, mine ? 0.1 : 0.12)), css(mix(p, BLACK, mine ? 0.36 : 0.52))); c.fill();
    } else if (p && q > 8) { // hexagone
      const u = q / 13; c.beginPath();
      c.moveTo(-7.5 * u, -13 * u); c.lineTo(7.5 * u, -13 * u); c.lineTo(14.5 * u, 0); c.lineTo(7.5 * u, 13 * u); c.lineTo(-7.5 * u, 13 * u); c.lineTo(-14.5 * u, 0);
      c.closePath(); c.fillStyle = mine ? '#fff' : css(mix(p, BLACK, 0.62)); c.fill(); c.lineWidth = 2; c.strokeStyle = css(mine ? mix(p, BLACK, 0.4) : mix(p, WHITE, 0.45)); c.stroke();
    }
    const size = (p && q > 8 ? q * (this.theme === 'fantastique' ? 1.24 : 1.15) : Math.max(11.5, q * 1.25)) * (txt.length > 2 ? 0.8 : 1);
    c.font = `700 ${size}px ${this.font}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    const dark = mine && q > 8 && this.theme !== 'fantastique'; // chiffre sombre sur jeton blanc
    if (!dark) { c.lineWidth = size * 0.26; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(txt, 0, 0.5); }
    c.fillStyle = dark ? '#14181a' : this.theme === 'fantastique' ? '#fff6df' : '#fff'; c.fillText(txt, 0, 0.5);
    this.sprites.set(key, e); return e;
  }
  private hills(c: CanvasRenderingContext2D, sc: Scene) {
    const u = (this.tokenSize() / 13) * 1.12;
    for (const t of this.map.hills) {
      if (sc.owner === undefined || !this.map.territories[t].hill || !this.showHills) continue; const [x, y] = this.at(t), o = sc.owner[t]; if (!this.on(x, y)) continue;
      c.beginPath(); const P = this.theme === 'fantastique' ? [-17, 15, -17, -14, -11, -14, -11, -8, -6, -8, -6, -17, 6, -17, 6, -8, 11, -8, 11, -14, 17, -14, 17, 15] : [0, -20, 18, -10, 18, 10, 0, 20, -18, 10, -18, -10];
      for (let i = 0; i < P.length; i += 2) i ? c.lineTo(x + P[i] * u, y + P[i + 1] * u) : c.moveTo(x + P[0] * u, y + P[1] * u);
      c.closePath(); c.fillStyle = css(o >= 0 ? mix(this.pc[o], this.col.panel, 0.45) : this.col.panel); c.fill(); c.lineWidth = 3.6; c.strokeStyle = '#000'; c.stroke(); c.lineWidth = 1.8; c.strokeStyle = css(this.col.accent); c.stroke();
    }
  }
  /** Territoires de la mission : contour doré et cible autour de l'effectif, visibles même dans le brouillard. */
  private marks(c: CanvasRenderingContext2D, sc: Scene) {
    if (!sc.goals?.size) return;
    this.world(c, () => { for (const t of sc.goals!) { c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 5.5 / this.k; c.stroke(this.paths[t]); c.strokeStyle = css(GOLD); c.lineWidth = 2.6 / this.k; c.stroke(this.paths[t]); } });
    const r = Math.max(13, this.tokenSize() * 1.75);
    for (const t of sc.goals) {
      const [x, y] = this.at(t), o = sc.owner[t]; if (!this.on(x, y)) continue;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css(o >= 0 ? mix(this.pc[o], BLACK, 0.45) : this.col.panel, 0.88); c.fill();
      const ring = () => { c.beginPath(); c.arc(x, y, r, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * r * 0.86, y + b * r * 0.86); c.lineTo(x + a * r * 1.32, y + b * r * 1.32); } };
      ring(); c.lineWidth = 5; c.strokeStyle = '#000'; c.stroke(); ring(); c.lineWidth = 2.4; c.strokeStyle = css(GOLD); c.stroke();
      if (o === UNKNOWN || (o === NEUTRAL && this.medR * this.k < 9 && this.k < this.crowd.need)) { c.beginPath(); c.arc(x, y, r * 0.28, 0, 7); c.fillStyle = css(GOLD); c.fill(); }
    }
  }
  /** Monuments : au-dessus de l'effectif, ou à sa place quand il ne s'écrit pas. Leur place est connue de tous, même dans le brouillard. */
  private sites(c: CanvasRenderingContext2D, sc: Scene, s: number, far: boolean, room: Set<number> | null) {
    // Sur une carte vue de loin, des monuments voisins rapetissent plutôt que de se couvrir.
    const S = clamp(Math.min(this.medR * this.k * 1.3, 54), Math.min(24, Math.max(16, this.siteGap * this.k * 1.3)), 54), B = this.badgeSize(), shown = this.shownBadges(B), need = S * 0.4 + B * 0.6;
    const cubes = this.map.regions.filter((_, i) => shown.has(i)).map((r) => [r.x * this.k + this.x, r.y * this.k + this.y]);
    const free = (x: number, y: number) => cubes.every(([X, Y]) => Math.abs(X - x) > need || Math.abs(Y - y) > need);
    for (const t of sitesOf(this.map)) {
      const [x, y] = this.at(t); if (!this.on(x, y, S + 30)) continue;
      const pic = siteSprite(this.map.territories[t].site!, () => this.dirty()); if (!pic) continue;
      const o = sc.owner[t], a = sc.armies[t], bare = o === UNKNOWN || (o === NEUTRAL && a === null) || (room ? (o === NEUTRAL || a === 0) && !room.has(t) : o === NEUTRAL && far && !sc.targets?.has(t));
      c.globalAlpha = (sc.targets && !sc.targets.has(t) && !sc.selected?.has(t)) || (sc.region != null && this.map.territories[t].region !== sc.region) ? 0.5 : 1;
      // Au-dessus de l'effectif ; dessous ou à côté si le cube d'une zone est déjà là.
      const up = s * 0.85 + S * 0.45, side = s * 0.75 + S * 0.5, spots = bare ? [[0, 0], [0, -up * 0.6], [0, up * 0.6]] : [[0, -up], [0, up], [-side, 0], [side, 0]];
      const [dx, dy] = spots.find(([a, b]) => free(x + a, y + b)) ?? spots[0];
      c.drawImage(pic, x + dx - S / 2, y + dy - S / 2, S, S); c.globalAlpha = 1;
    }
  }
  /** Petit coffre doré, au-dessus de l'effectif. */
  private chest(c: CanvasRenderingContext2D, x: number, y: number, u: number) {
    const w = u, h = u * 0.72; c.lineWidth = 1.4; c.strokeStyle = '#1a1206';
    c.beginPath(); c.moveTo(x - w, y - h * 0.1); c.quadraticCurveTo(x - w, y - h, x - w * 0.6, y - h); c.lineTo(x + w * 0.6, y - h); c.quadraticCurveTo(x + w, y - h, x + w, y - h * 0.1); c.closePath(); c.fillStyle = '#ffd34d'; c.fill(); c.stroke();
    c.beginPath(); c.rect(x - w, y - h * 0.1, w * 2, h); c.fillStyle = '#c98a1b'; c.fill(); c.stroke();
    c.beginPath(); c.rect(x - w * 0.2, y - h * 0.32, w * 0.4, h * 0.55); c.fillStyle = '#fff3c4'; c.fill(); c.stroke();
  }
  /** Couronne de la Reine des Fées, posée sur l'effectif : `y` est le bas de la couronne. */
  private crown(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
    const P = [-0.8, 0, -1, -0.95, -0.45, -0.5, 0, -1.25, 0.45, -0.5, 1, -0.95, 0.8, 0]; c.beginPath();
    for (let i = 0; i < P.length; i += 2) i ? c.lineTo(x + P[i] * r, y + P[i + 1] * r) : c.moveTo(x + P[0] * r, y + P[1] * r);
    c.closePath(); c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = '#1a1206'; c.stroke(); c.fillStyle = '#ff9be0'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = '#fff'; c.stroke();
  }
  /** Bombe à retardement et son compte à rebours. */
  private fuse(c: CanvasRenderingContext2D, x: number, y: number, r: number, left: number) {
    c.beginPath(); c.moveTo(x + r * 0.5, y - r * 0.7); c.quadraticCurveTo(x + r * 0.9, y - r * 1.5, x + r * 1.5, y - r * 1.2); c.lineWidth = 3.4; c.strokeStyle = '#000'; c.stroke(); c.lineWidth = 1.6; c.strokeStyle = '#e8c98a'; c.stroke();
    c.beginPath(); c.arc(x + r * 1.5, y - r * 1.2, r * 0.32, 0, 7); c.fillStyle = '#ffb02e'; c.fill();
    c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = left <= 1 ? '#b3160f' : '#1b1d22'; c.fill(); c.lineWidth = 1.8; c.strokeStyle = '#ff6a4d'; c.stroke(); this.text(c, String(left), x, y + 0.5, r * 1.35, '#fff');
  }
  showHills = true;
  /** Dézoomé, deux carrés peuvent se toucher : le plus gros bonus reste, l'autre revient en zoomant. */
  private shownBadges(S: number): Set<number> {
    if (this.overall) return new Set();
    if (this.badgeK === this.k) return this.badgeSet;
    const R = this.map.regions, gap = (S * 1.2) / this.k, kept: number[] = [];
    for (const i of R.map((_, i) => i).sort((a, b) => R[b].value - R[a].value || a - b)) if (kept.every((j) => Math.abs(R[i].x - R[j].x) > gap || Math.abs(R[i].y - R[j].y) > gap)) kept.push(i);
    this.badgeK = this.k; return (this.badgeSet = new Set(kept));
  }
  private badgeK = 0; private badgeSet = new Set<number>();
  /** Bonus de zone : un petit cube à la couleur de la zone. */
  private badges(c: CanvasRenderingContext2D, sc: Scene) {
    const S = this.badgeSize(), d = Math.max(2.5, S * 0.18);
    const shown = this.shownBadges(S);
    this.map.regions.forEach((r, i) => {
      const x = r.x * this.k + this.x, y = r.y * this.k + this.y; if (!this.on(x, y)) return;
      const on = sc.region === i; if (!on && !shown.has(i)) return;
      const s = on ? S * 1.25 : S, z = this.zoneColor[i], o = sc.owner[r.members[0]], full = o >= 0 && r.members.every((t) => sc.owner[t] === o), l = x - s / 2, t = y - s / 2;
      c.globalAlpha = sc.region != null && !on ? 0.5 : 1;
      c.fillStyle = css(mix(z, WHITE, 0.45)); c.beginPath(); c.moveTo(l, t); c.lineTo(l + d, t - d); c.lineTo(l + s + d, t - d); c.lineTo(l + s, t); c.fill();
      c.fillStyle = css(mix(z, BLACK, 0.45)); c.beginPath(); c.moveTo(l + s, t); c.lineTo(l + s + d, t - d); c.lineTo(l + s + d, t + s - d); c.lineTo(l + s, t + s); c.fill();
      c.fillStyle = css(mix(z, BLACK, 0.3)); c.fillRect(l, t, s, s); c.lineWidth = 1.5; c.strokeStyle = css(mix(z, WHITE, 0.3)); c.strokeRect(l, t, s, s);
      if (full) { c.lineWidth = 2.5; c.strokeStyle = '#fff'; c.strokeRect(l - 3, t - d - 2, s + d + 5, s + d + 5); }
      this.text(c, String(r.value), x, y + 0.5, s * 0.74, '#fff'); c.globalAlpha = 1;
    });
  }

  // ---------- Flèches ----------
  /** Chemin d'une région à l'autre, en coordonnées de la carte : un seul trait ou, quand il fait le tour du monde, deux, coupés au bord. */
  private legs(a: number, b: number): Leg[] {
    const T = this.map.territories, A: Pt = [T[a].x, T[a].y], B: Pt = [T[b].x, T[b].y], w = this.map.wrap; if (!w || Math.abs(A[0] - B[0]) < (w[1] - w[0]) / 2) return [[A, B]];
    const east = A[0] > B[0], out = w[east ? 1 : 0], back = w[east ? 0 : 1], d1 = Math.abs(out - A[0]), d2 = Math.abs(back - B[0]), y = A[1] + ((B[1] - A[1]) * d1) / (d1 + d2 || 1); return [[A, [out, y]], [[back, y], B]];
  }
  private legsAt(a: number, b: number): Leg[] { const p = ([x, y]: Pt): Pt => [x * this.k + this.x, y * this.k + this.y]; return this.legs(a, b).map(([A, B]) => [p(A), p(B)]); }
  /** Géométrie à l'écran : départ, sommet de l'arche, pointe. */
  private arrowGeo([A, B]: Leg) {
    const dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1, s = this.tokenSize();
    const w = clamp(L * 0.2, 9, 21), cut = Math.min(L * 0.22, s * 0.9), end = Math.min(L * 0.3, s * 1.25), ux = dx / L, uy = dy / L;
    return { p0: [A[0] + ux * cut, A[1] + uy * cut], tip: [B[0] - ux * end, B[1] - uy * end], lift: L * 0.13, w, L };
  }
  /** Flèche en relief : ombre au sol, tranche sombre, dessus en dégradé. `u` : part déployée, de 0 à 1. */
  private arrow(c: CanvasRenderingContext2D, a: number, b: number, color: RGB, u: number, alpha: number, active: boolean, spring = false) {
    const L = this.legsAt(a, b); L.forEach((l, i) => { const v = L.length > 1 && !spring ? clamp(u * 2 - i, 0, 1) : u; if (v > 0) this.leg(c, l, color, v, alpha, active, spring); });
  }
  private leg(c: CanvasRenderingContext2D, l0: Leg, color: RGB, u: number, alpha: number, active: boolean, spring: boolean) {
    const g = this.arrowGeo(l0), e = spring ? 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 : 1 - (1 - u) ** 3, w = g.w * Math.min(1, 0.45 + 0.55 * e); if (e < 0.05) return;
    const p0 = g.p0, tip = [p0[0] + (g.tip[0] - p0[0]) * e, p0[1] + (g.tip[1] - p0[1]) * e], lift = g.lift * e, C = [(p0[0] + tip[0]) / 2, (p0[1] + tip[1]) / 2 - lift * 2];
    const B = (t: number) => [(1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * C[0] + t * t * tip[0], (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * C[1] + t * t * tip[1]];
    const len = Math.hypot(tip[0] - p0[0], tip[1] - p0[1]) || 1, head = Math.min(0.55, (w * 1.05) / len), N = 8, l: number[][] = [], r: number[][] = [];
    const nrm = (t: number) => { const p = B(Math.max(0, t - 0.02)), q = B(Math.min(1, t + 0.02)), h = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [-(q[1] - p[1]) / h, (q[0] - p[0]) / h]; };
    for (let i = 0; i <= N; i++) { const t = ((1 - head) * i) / N, p = B(t), n = nrm(t), h = w * (0.17 + (0.13 * i) / N); l.push([p[0] + n[0] * h, p[1] + n[1] * h]); r.push([p[0] - n[0] * h, p[1] - n[1] * h]); }
    const q = B(1 - head), n = nrm(1 - head), poly = [...l, [q[0] + n[0] * w * 0.68, q[1] + n[1] * w * 0.68], tip, [q[0] - n[0] * w * 0.68, q[1] - n[1] * w * 0.68], ...r.reverse()];
    const shape = (ox: number, oy: number) => { c.beginPath(); poly.forEach((p, i) => (i ? c.lineTo(p[0] + ox, p[1] + oy) : c.moveTo(p[0] + ox, p[1] + oy))); c.closePath(); };
    const th = Math.max(2.5, w * 0.26); c.globalAlpha = alpha;
    c.fillStyle = 'rgba(0,0,0,.32)'; shape(th * 0.8, th * 2.2); c.fill();
    c.fillStyle = css(mix(color, BLACK, 0.55)); c.strokeStyle = 'rgba(0,0,0,.75)'; c.lineWidth = 1.4; for (let i = th; i > 0; i -= 1.2) { shape(0, i); c.fill(); } shape(0, th); c.stroke();
    const gr = c.createLinearGradient(p0[0], p0[1], tip[0], tip[1]); gr.addColorStop(0, css(mix(color, BLACK, 0.18))); gr.addColorStop(0.55, css(color)); gr.addColorStop(1, css(mix(color, WHITE, 0.32)));
    shape(0, 0); c.fillStyle = gr; c.fill(); c.lineWidth = active ? 2.4 : 1.2; c.strokeStyle = active ? '#fff' : css(mix(color, WHITE, 0.6)); c.stroke(); c.globalAlpha = 1;
  }
  private plate(c: CanvasRenderingContext2D, a: Arrow, active: boolean) {
    for (const l of this.legsAt(a.from, a.to)) this.plateOn(c, a, active, l);
  }
  private plateOn(c: CanvasRenderingContext2D, a: Arrow, active: boolean, leg: Leg) {
    const g = this.arrowGeo(leg), x = (g.p0[0] + g.tip[0]) / 2, y = (g.p0[1] + g.tip[1]) / 2 - g.lift, s = clamp(g.w * 0.8, 11.5, 16); if (!this.on(x, y)) return;
    c.font = `700 ${s}px ${this.font}`; const t = String(a.n), w = Math.max(s * 1.35, c.measureText(t).width + s * 0.7), h = s * 1.35;
    c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, 4); c.fillStyle = active ? '#fff' : '#14181a'; c.fill(); c.lineWidth = 1.6; c.strokeStyle = active ? '#14181a' : '#fff'; c.stroke();
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = active ? '#14181a' : '#fff'; c.fillText(t, x, y + 0.5);
  }

  render(sc: Scene) {
    const old = this.scene, same = this.patchBase(sc);
    const key = [...(sc.links ?? [])].join() + '|' + (sc.targets ? [...(sc.selected ?? [])].join() : ''); if (key !== this.shown) { this.shown = key; this.since = performance.now(); }
    if (sc.region !== old?.region) this.zoneSince = performance.now();
    this.scene = { ...sc, owner: sc.owner.slice() }; if (!same) this.baseOk = this.miniOk = false; this.dirty();
  }

  /** Dessine tout de suite une image complète, à taille imposée. Rien ne dépend de l'heure. */
  shot(sc: Scene, effects: Effect[]): HTMLCanvasElement { this.effects = effects; this.render(sc); this.frame(0); return this.el; }

  // ---------- Animations de résolution ----------
  private fx(ms: number, draw: Fx['draw'], done?: () => void) { this.fxs.push({ t0: performance.now(), ms, draw, done }); this.dirty(); }
  shoot(from: number | null, to: number, who: number, n: number | null, ms: number): Promise<void> {
    if (from === null || from === to) return Promise.resolve();
    return new Promise((ok) => this.fx(ms, (c, u) => this.drawEffect(c, { k: 'tir', from, to, who, n: n ?? NaN, u }), ok));
  }
  /** Petit texte qui s'élève (pertes, renforts). `who` : -1 pour neutre. */
  float(t: number, text: string, who: number, ms: number, dx = 0) { this.fx(ms, (c, u) => this.drawEffect(c, { k: 'texte', t, text, who, u, dx })); }
  pulse(t: number, who: number | 'echec', ms: number) { this.fx(ms, (c, u) => this.drawEffect(c, { k: 'eclat', t, who, u })); }
  /** Taille d'un effet : pleine de près, réduite quand toute la carte est à l'écran. */
  private fxSize(full: number) { return full * clamp((this.medR * this.k) / 24, 0.62, 1); }
  private drawEffect(c: CanvasRenderingContext2D, e: Effect) {
    const u = e.u;
    if (e.k === 'tir') {
      const { from, to, who, n } = e; this.arrow(c, from, to, e.light ? mix(this.pc[who], WHITE, 0.45) : this.pc[who], Math.max(0.12, u), (e.alpha ?? 1) * (e.light ? 0.8 : 1), !e.light);
      if (n === null) return; // flèche arrivée, qui s'efface
      const L = this.legsAt(from, to), i = L.length > 1 && u > 0.5 ? 1 : 0, v = L.length > 1 ? u * 2 - i : u, [A, B] = L[i], g = this.arrowGeo(L[i]), x = A[0] + (B[0] - A[0]) * v, y = A[1] + (B[1] - A[1]) * v - Math.sin(v * Math.PI) * g.lift * 1.4;
      const r = this.fxSize(14); c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = css(mix(this.pc[who], BLACK, 0.35)); c.fill(); c.lineWidth = 2; c.strokeStyle = '#fff'; c.stroke(); this.text(c, Number.isNaN(n) ? '?' : String(n), x, y + 0.5, r * 1.07, '#fff');
    } else if (e.k === 'texte') {
      const [x, y] = this.at(e.t), z = this.fxSize(21) / 21; c.globalAlpha = u < 0.15 ? u / 0.15 : 1 - Math.max(0, u - 0.5) * 2; this.text(c, e.text, x + e.dx * z, y - (16 + 28 * u) * z, 21 * z, css(e.who < 0 ? WHITE : mix(this.pc[e.who], WHITE, 0.45))); c.globalAlpha = 1;
    } else this.world(c, () => { c.globalAlpha = 0.9 * (1 - u); c.fillStyle = e.who === 'echec' ? '#14181a' : css(e.who < 0 ? WHITE : mix(this.pc[e.who], WHITE, 0.6)); c.fill(this.paths[e.t]); c.globalAlpha = 1; });
  }
}
