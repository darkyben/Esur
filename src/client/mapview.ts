import { NEUTRAL, UNKNOWN, type MapDef } from '../engine/engine';
import type { Theme } from '../engine/protocol';
import { s } from './ui';

export interface Arrow { from: number; to: number; n: number; kind: 'ordre' | 'actif' | 'transfert'; color?: number }
export interface Scene {
  owner: number[]; armies: (number | null)[]; me: number;
  added?: Map<number, number>; todo?: Set<number>; hold?: Set<number>; selected?: number | null; targets?: Set<number>; arrows?: Arrow[]; region?: number | null;
}
const TOKENS: Record<Theme, string> = {
  fantastique: 'M-12-12Q0-15 12-12V1Q11 10 0 15Q-11 10-12 1Z',
  spatial: 'M-7.500-13H7.500L14 0L7.500 13H-7.500L-14 0Z',
};
const HILL: Record<Theme, string> = {
  fantastique: 'M-17 15V-9h5v5h6v-9h12v9h6v-5h5V15Z',
  spatial: 'M0-19L18-9V9L0 19L-18 9V-9Z',
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Carte SVG : zoom, déplacement, sélection, et rendu d'une scène. */
export class MapView {
  svg: SVGSVGElement; world: SVGGElement;
  k = 1; x = 0; y = 0; min = 0.3;
  onTap: (t: number | null) => void = () => {};
  onRegion: (r: number) => void = () => {};
  /** Marges couvertes par l'interface, pour centrer dans la partie visible. */
  pad = { top: 90, bottom: 190, left: 0, right: 0 };
  scene: Scene | null = null;
  private terr: SVGElement[] = []; private zone: SVGElement[] = []; private token: SVGGElement[] = []; private badge: SVGGElement[] = []; private name: SVGElement[] = []; private hill = new Map<number, SVGGElement>();
  private arrows = s('g', { class: 'arrows' }); private marks = s('g', { class: 'marks' }); fx = s('g', { class: 'fx' }) as SVGGElement;
  private anim = 0; private userMoved = false;

  constructor(private root: HTMLElement, private map: MapDef, private theme: Theme) {
    const g = (c: string) => s('g', { class: c }) as SVGGElement;
    const defs = s('defs');
    defs.innerHTML = `<pattern id="fog" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="9" height="9" class="fog-a"/><rect width="3.500" height="9" class="fog-b"/></pattern>
<pattern id="sea" width="${theme === 'spatial' ? 260 : 120}" height="${theme === 'spatial' ? 260 : 60}" patternUnits="userSpaceOnUse">${theme === 'spatial'
      ? Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 97) % 260}" cy="${(i * 61 + i * i * 7) % 260}" r="${i % 7 === 0 ? 1.7 : i % 3 ? 0.6 : 1}" class="star"/>`).join('')
      : '<path d="M8 18q8-7 16 0t16 0M70 46q8-7 16 0t16 0" class="wave"/>'}</pattern>
<marker id="tip" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="3.200" markerHeight="3.200" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="context-stroke"/></marker>`;
    this.svg = s('svg', { class: 'map', role: 'application', 'aria-label': 'Carte : ' + map.name }, defs) as SVGSVGElement;
    this.world = g('world');
    const land = map.territories.map((t) => t.d).join('');
    const terr = g('territories'), zones = g('zones'), hills = g('hills'), names = g('names'), tokens = g('tokens'), badges = g('badges');
    map.territories.forEach((t, i) => {
      const p = s('path', { d: t.d, 'data-t': i }); this.terr.push(p); terr.append(p);
      const nm = s('text', { class: 'tname', 'data-t': i }, theme === 'spatial' ? t.sci : t.name); this.name.push(nm); names.append(nm);
      if (t.hill) { const m = s('g', { class: 'hill', 'data-t': i }, s('path', { d: HILL[theme] })) as SVGGElement; this.hill.set(i, m); hills.append(m); }
      const tk = s('g', { class: 'token', 'data-t': i }, s('circle', { r: 19, class: 'halo' }), s('path', { d: TOKENS[theme] }), s('text', { y: 5 }), s('text', { class: 'plus', x: 13, y: -9 })) as SVGGElement;
      this.token.push(tk); tokens.append(tk);
    });
    map.regions.forEach((r, i) => {
      const z = s('path', { d: r.d, class: 'zone' }); this.zone.push(z); zones.append(z);
      const b = s('g', { class: 'badge', 'data-r': i }, s('rect', { x: -14, y: -10, width: 28, height: 20, rx: theme === 'spatial' ? 2 : 10 }), s('text', { y: 4.5 }, '+' + r.value)) as SVGGElement;
      this.badge.push(b); badges.append(b);
    });
    const links = g('links'); for (const [a, b] of map.seaLinks) { const A = map.territories[a], B = map.territories[b]; links.append(s('path', { d: `M${A.x} ${A.y}L${B.x} ${B.y}` })); }
    this.world.append(s('rect', { x: -3000, y: -3000, width: 7000, height: 7000, class: 'sea' }), s('rect', { x: -3000, y: -3000, width: 7000, height: 7000, fill: 'url(#sea)' }),
      s('path', { d: land, class: 'shelf2' }), s('path', { d: land, class: 'shelf' }), terr,
      s('path', { d: map.borders.inner, class: 'inner' }), s('path', { d: map.borders.region, class: 'region' }), zones, links, this.marks, hills, this.arrows, names, badges, tokens, this.fx);
    this.svg.append(this.world); root.append(this.svg);
    this.bind();
    new ResizeObserver(() => { if (!this.userMoved) this.fit(false); else this.apply(); }).observe(root);
  }

  private bind() {
    const pts = new Map<number, { x: number; y: number }>();
    let moved = 0, start: EventTarget | null = null, lastTap = 0, dist = 0, vx = 0, vy = 0;
    const pos = (e: PointerEvent | WheelEvent) => { const r = this.svg.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    this.svg.addEventListener('pointerdown', (e) => {
      cancelAnimationFrame(this.anim); this.svg.setPointerCapture(e.pointerId); pts.set(e.pointerId, pos(e));
      if (pts.size === 1) { moved = 0; start = document.elementFromPoint(e.clientX, e.clientY); vx = vy = 0; } else { moved = 99; const [a, b] = [...pts.values()]; dist = Math.hypot(a.x - b.x, a.y - b.y); }
    });
    this.svg.addEventListener('pointermove', (e) => {
      const o = pts.get(e.pointerId); if (!o) return; const p = pos(e);
      if (pts.size === 1) {
        moved += Math.hypot(p.x - o.x, p.y - o.y);
        if (moved > 7) { this.userMoved = true; vx = p.x - o.x; vy = p.y - o.y; this.x += vx; this.y += vy; this.apply(); }
        pts.set(e.pointerId, p);
      } else {
        const before = [...pts.values()], c0 = { x: (before[0].x + before[1].x) / 2, y: (before[0].y + before[1].y) / 2 };
        pts.set(e.pointerId, p);
        const [a, b] = [...pts.values()], c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.hypot(a.x - b.x, a.y - b.y);
        this.x += c.x - c0.x; this.y += c.y - c0.y; this.userMoved = true; this.zoomAt(c.x, c.y, d / (dist || d)); dist = d;
      }
    });
    const up = (e: PointerEvent) => {
      if (!pts.delete(e.pointerId)) return;
      if (e.type === 'pointercancel' || pts.size) return;
      if (moved <= 7) {
        const p = pos(e), now = performance.now(), el = (start as Element | null)?.closest?.('[data-t],[data-r]') as SVGElement | null;
        const dbl = now - lastTap < 280; lastTap = now;
        if (el?.dataset.r !== undefined) return this.onRegion(+el.dataset.r);
        let t = el ? +el.dataset.t! : -1;
        if (t < 0) { // à côté d'une côte : le jeton le plus proche fait l'affaire
          let bd = 30; this.map.territories.forEach((d, i) => { const q = Math.hypot(d.x * this.k + this.x - p.x, d.y * this.k + this.y - p.y); if (q < bd) { bd = q; t = i; } });
        }
        if (dbl && t < 0) { this.userMoved = true; this.zoomTo(p.x, p.y, 1.8); return; }
        this.onTap(t < 0 ? null : t);
      } else if (Math.hypot(vx, vy) > 3) {
        const glide = () => { vx *= 0.92; vy *= 0.92; this.x += vx; this.y += vy; this.apply(); if (Math.hypot(vx, vy) > 0.4) this.anim = requestAnimationFrame(glide); };
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) glide();
      }
    };
    this.svg.addEventListener('pointerup', up); this.svg.addEventListener('pointercancel', up);
    this.svg.addEventListener('wheel', (e) => { e.preventDefault(); cancelAnimationFrame(this.anim); this.userMoved = true; const p = pos(e); this.zoomAt(p.x, p.y, Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); }, { passive: false });
  }
  private zoomAt(px: number, py: number, f: number) {
    const k = clamp(this.k * f, this.min * 0.8, 6), r = k / this.k;
    this.x = px - (px - this.x) * r; this.y = py - (py - this.y) * r; this.k = k; this.apply();
  }
  private zoomTo(px: number, py: number, f: number) { const k = clamp(this.k * f, this.min * 0.8, 6), r = k / this.k; this.glideTo(px - (px - this.x) * r, py - (py - this.y) * r, k); }
  zoomBy(f: number) { this.userMoved = true; const r = this.root.getBoundingClientRect(); this.zoomTo(r.width / 2, r.height / 2, f); }

  private glideTo(x: number, y: number, k: number, ms = 380) {
    cancelAnimationFrame(this.anim);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { this.x = x; this.y = y; this.k = k; return this.apply(); }
    const a = { x: this.x, y: this.y, k: this.k }, t0 = performance.now();
    const f = (t: number) => { const u = clamp((t - t0) / ms, 0, 1), e = 1 - Math.pow(1 - u, 3); this.x = a.x + (x - a.x) * e; this.y = a.y + (y - a.y) * e; this.k = a.k + (k - a.k) * e; this.apply(); if (u < 1) this.anim = requestAnimationFrame(f); };
    this.anim = requestAnimationFrame(f);
  }
  private box() { const r = this.root.getBoundingClientRect(), p = this.pad; return { x: p.left, y: p.top, w: Math.max(80, r.width - p.left - p.right), h: Math.max(80, r.height - p.top - p.bottom) }; }
  /** Cadre des territoires (ou toute la carte). */
  fit(animate = true, ids?: number[], floor = 0) {
    const b = this.box(); let [x0, y0, x1, y1] = this.map.bbox;
    this.min = Math.min(b.w / (x1 - x0), b.h / (y1 - y0)) * 0.96;
    if (ids?.length) {
      const m = 105, T = ids.map((i) => this.map.territories[i]);
      x0 = Math.min(...T.map((t) => t.x)) - m; x1 = Math.max(...T.map((t) => t.x)) + m; y0 = Math.min(...T.map((t) => t.y)) - m; y1 = Math.max(...T.map((t) => t.y)) + m;
    }
    const k = Math.max(floor, Math.min(b.w / (x1 - x0), b.h / (y1 - y0), 3) * 0.96);
    const x = b.x + b.w / 2 - ((x0 + x1) / 2) * k, y = b.y + b.h / 2 - ((y0 + y1) / 2) * k;
    this.userMoved = !!ids?.length;
    if (animate) this.glideTo(x, y, k); else { this.x = x; this.y = y; this.k = k; this.apply(); }
  }
  center(t: number, zoom = 1.25) {
    const b = this.box(), T = this.map.territories[t], k = Math.max(this.k, zoom); this.userMoved = true;
    this.glideTo(b.x + b.w / 2 - T.x * k, b.y + b.h / 2 - T.y * k, k);
  }
  /** Le territoire est-il confortablement visible ? */
  inView(t: number) { const b = this.box(), T = this.map.territories[t], x = T.x * this.k + this.x, y = T.y * this.k + this.y; return x > b.x + 26 && x < b.x + b.w - 26 && y > b.y + 26 && y < b.y + b.h - 26; }

  private apply() {
    this.world.setAttribute('transform', `translate(${this.x.toFixed(2)} ${this.y.toFixed(2)}) scale(${this.k.toFixed(4)})`);
    const px = clamp(11.5 + (this.k - 0.35) * 6, 9.5, 17), sc = px / 13 / this.k; // taille à l'écran presque constante
    const T = this.map.territories;
    T.forEach((t, i) => {
      this.token[i].setAttribute('transform', `translate(${t.x} ${t.y}) scale(${sc.toFixed(3)})`);
      this.name[i].setAttribute('transform', `translate(${t.x} ${t.y + 27 * sc}) scale(${(sc * 0.8).toFixed(3)})`);
      this.hill.get(i)?.setAttribute('transform', `translate(${t.x} ${t.y}) scale(${(sc * 1.45).toFixed(3)})`);
    });
    this.map.regions.forEach((r, i) => this.badge[i].setAttribute('transform', `translate(${r.x} ${r.y}) scale(${(sc * (this.k < 0.6 ? 0.62 : 0.8)).toFixed(3)})`));
    this.svg.classList.toggle('near', this.k > 1.05); this.svg.style.setProperty('--k', String(this.k));
    this.arrows.style.setProperty('--aw', (clamp(3.5 + this.k * 1.2, 3.5, 7) / this.k).toFixed(2));
    if (this.lastSc !== sc) { this.lastSc = sc; for (const l of this.arrows.querySelectorAll<SVGElement>('.an')) l.setAttribute('transform', `translate(${l.dataset.x} ${l.dataset.y}) scale(${(sc * 0.8).toFixed(3)})`); }
  }
  private lastSc = 0;

  arrowPath(a: number, b: number): { d: string; mx: number; my: number } {
    const A = this.map.territories[a], B = this.map.territories[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, o = L * 0.13;
    const cut = Math.min(L * 0.3, 15), cx = (A.x + B.x) / 2 - (dy / L) * o, cy = (A.y + B.y) / 2 + (dx / L) * o;
    const u = (px: number, py: number) => { const vx = cx - px, vy = cy - py, l = Math.hypot(vx, vy) || 1; return [px + (vx / l) * cut, py + (vy / l) * cut]; };
    const p = u(A.x, A.y), q = u(B.x, B.y);
    return { d: `M${p[0].toFixed(1)} ${p[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`, mx: (p[0] + q[0] + 2 * cx) / 4, my: (p[1] + q[1] + 2 * cy) / 4 };
  }

  render(sc: Scene) {
    this.scene = sc;
    const cls = (o: number) => (o === UNKNOWN ? 'fogged' : o === NEUTRAL ? 'neutral' : 'p' + o);
    this.map.territories.forEach((t, i) => {
      const o = sc.owner[i], a = sc.armies[i], mine = o === sc.me && o >= 0;
      const st = (sc.selected === i ? ' sel' : '') + (sc.targets?.has(i) ? ' target' : '') + (sc.targets && !sc.targets.has(i) && sc.selected !== i ? ' dim' : '');
      this.terr[i].setAttribute('class', cls(o) + (mine ? ' mine' : '') + (o >= 0 && a === null ? ' hazy' : '') + st);
      const tk = this.token[i], todo = sc.todo?.has(i);
      tk.setAttribute('class', `token ${cls(o)}${mine ? ' mine' : ''}${todo ? ' todo' : ''}${st}${o === UNKNOWN || (o === NEUTRAL && a === null) ? ' hidden' : ''}`);
      const txt = tk.childNodes[2] as SVGElement, v = a === null ? '?' : String(a); if (txt.textContent !== v) txt.textContent = v;
      txt.setAttribute('class', v.length > 2 ? 'long' : '');
      const add = sc.added?.get(i); (tk.childNodes[3] as SVGElement).textContent = add ? '+' + add : '';
      this.hill.get(i)?.setAttribute('class', 'hill ' + cls(o));
    });
    this.map.regions.forEach((r, i) => {
      const o = sc.owner[r.members[0]], full = o >= 0 && r.members.every((t) => sc.owner[t] === o);
      this.zone[i].setAttribute('class', `zone${full ? ' full p' + o : ''}${sc.region === i ? ' show' : ''}`);
      this.badge[i].setAttribute('class', `badge${full ? ' full p' + o : ''}${sc.region === i ? ' show' : ''}`);
    });
    this.arrows.replaceChildren(...(sc.arrows ?? []).flatMap((a) => {
      const p = this.arrowPath(a.from, a.to);
      const lab = s('g', { class: 'an ' + a.kind, 'data-x': p.mx.toFixed(1), 'data-y': p.my.toFixed(1), 'data-t': a.to }, s('rect', { x: -12, y: -9, width: 24, height: 18, rx: 5 }), s('text', { y: 4.5 }, String(a.n)));
      return [s('path', { d: p.d, class: `arrow under` }), s('path', { d: p.d, class: `arrow ${a.kind}`, 'marker-end': 'url(#tip)' }), lab];
    }));
    this.lastSc = 0; this.apply();
  }

  /** Animation d'une flèche de combat ; se termine quand elle atteint sa cible. */
  async shoot(from: number | null, to: number, who: number, n: number | null, ms: number) {
    if (from === null || from === to) return;
    const p = this.arrowPath(from, to), el = s('path', { d: p.d, class: `shot p${who}`, 'marker-end': 'url(#tip)', pathLength: 1 }) as SVGPathElement, T = this.map.territories[to], F = this.map.territories[from];
    const z = 1 / this.k, tag = s('g', { class: `pop p${who}` }, s('rect', { x: -15, y: -11, width: 30, height: 22, rx: 6 }), s('text', { y: 5 }, n === null ? '?' : String(n)));
    this.fx.append(el, tag);
    await tag.animate([{ transform: `translate(${F.x}px,${F.y}px) scale(${z})` }, { transform: `translate(${p.mx}px,${p.my}px) scale(${z * 1.25})`, offset: 0.55 }, { transform: `translate(${T.x}px,${T.y}px) scale(${z})` }], { duration: ms, easing: 'cubic-bezier(.5,0,.8,.6)', fill: 'forwards' }).finished.catch(() => {});
    tag.remove(); el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.8 }).finished.then(() => el.remove(), () => el.remove());
  }
  /** Petit texte qui s'élève (pertes, renforts). */
  float(t: number, text: string, cls: string, ms: number, dx = 0) {
    const T = this.map.territories[t], z = 1 / this.k, el = s('text', { class: 'float ' + cls }, text);
    this.fx.append(el);
    el.animate([{ transform: `translate(${T.x + dx * z}px,${T.y - 16 * z}px) scale(${z * 0.7})`, opacity: 0 }, { opacity: 1, offset: 0.2 }, { transform: `translate(${T.x + dx * z}px,${T.y - 44 * z}px) scale(${z})`, opacity: 0 }], { duration: ms, easing: 'ease-out' }).finished.then(() => el.remove(), () => el.remove());
  }
  pulse(t: number, cls: string, ms: number) {
    const el = s('path', { d: this.map.territories[t].d, class: 'pulse ' + cls }); this.fx.append(el);
    el.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: ms, easing: 'ease-out' }).finished.then(() => el.remove(), () => el.remove());
  }
}
