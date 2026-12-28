import { FACTIONS, MAPS, type MapDef } from '../engine/engine';
import type { Film } from '../engine/film';
import { MODE_NAMES, type Theme } from '../engine/protocol';
import { folkIcon } from './art';
import { crestImage } from './crest';
import { MapView, type Scene } from './mapview';
import type { Timeline } from './timeline';

/** L'image complète d'un instant de la partie, en 16:9 : la carte, le bandeau du tour et le tableau des armées. Sert à l'aperçu et à la vidéo. */
const W = 1920, H = 1080, LEFT = 1284, HEAD = 92;
/** La carte est dessinée comme sur un écran plus petit, puis agrandie : les chiffres restent lisibles dans la petite fenêtre de Discord. */
const ZOOM = 1.35;

export const mapOfFilm = (f: Film): MapDef => MAPS[f.settings.mapId];
/** Ce que montre la carte après `n` événements. Les coffres disparaissent avec leurs gardiens neutres. */
export function sceneOf(line: Timeline, t: number, me: number): Scene {
  const f = line.story.film, n = line.at(t), { owner, armies } = line.story.state(n), { creeps, fuses } = line.story.marks(n);
  return { owner: owner.slice(), armies: armies.slice(), me, creeps: new Set([...creeps].filter((x) => owner[x] < 0)), fuses, goals: new Set(f.winBy === 'mission' ? f.missions?.[f.winner] : []) };
}
/** Le bandeau : tour, carte et mode. */
export const headOf = (line: Timeline, t: number) => { const f = line.story.film, last = f.from + f.turns.length - 1; return { turn: `Tour ${f.from + line.turnAt(t)} sur ${last}`, map: `${mapOfFilm(f).name}, ${MODE_NAMES[f.settings.mode].toLowerCase()}` }; };
/** La partie est jouée : seul reste le vainqueur. */
export const finished = (line: Timeline, t: number) => line.at(t) === line.story.events.length && t > (line.shots.at(-1)?.hit ?? 0) + 350;

export class Poster {
  canvas = document.createElement('canvas'); private c: CanvasRenderingContext2D; private map: MapView; private back = document.createElement('canvas');
  private icons: (HTMLImageElement | HTMLCanvasElement | null)[] = []; private col: (n: string) => string; private f: Film; private s: number;

  private constructor(private line: Timeline, public height: number) {
    this.f = line.story.film; const s = this.s = height / H; this.canvas.width = Math.round(W * s); this.canvas.height = height; this.c = this.canvas.getContext('2d', { alpha: false })!;
    const st = getComputedStyle(document.documentElement); this.col = (n) => st.getPropertyValue('--' + n).trim();
    this.map = new MapView(document.createElement('div'), mapOfFilm(this.f), document.documentElement.dataset.theme as Theme, { w: LEFT / ZOOM, h: (H - HEAD) / ZOOM, scale: s * ZOOM });
    this.map.pad = { top: 16, bottom: 10, left: 10, right: 10 }; this.map.quiet = true; this.map.showHills = this.f.settings.mode === 'collines'; this.map.fit(false);
    this.drawBack();
  }
  /** Attend polices et emblèmes : la première image doit être complète. */
  static async make(line: Timeline, height: number): Promise<Poster> {
    await Promise.all(['600 60px "Grenze Gotisch"', '700 40px Aleo', '700 40px "Barlow Semi Condensed"', '500 40px "Barlow Semi Condensed"'].map((x) => document.fonts.load(x).catch(() => [])));
    const p = new Poster(line, height);
    p.icons = await Promise.all(p.f.seats.map(async (x, k) => { if (x.faction === 'aucun') return crestImage(x, p.col('p' + k)); const i = new Image(); i.src = folkIcon(x.faction); try { await i.decode(); return i; } catch { return null; } }));
    return p;
  }
  /** Tout ce qui ne bouge pas. */
  private drawBack() {
    const b = this.back, s = this.s; b.width = this.canvas.width; b.height = this.canvas.height; const c = b.getContext('2d', { alpha: false })!; c.scale(s, s);
    c.fillStyle = this.col('panel'); c.fillRect(0, 0, W, H);
    const g = c.createLinearGradient(LEFT, 0, W, H); g.addColorStop(0, '#2b3036'); g.addColorStop(1, '#171a1e'); c.fillStyle = g; c.fillRect(LEFT, 0, W - LEFT, H); c.fillRect(0, 0, LEFT, HEAD);
    const rule = (x: number, y: number, w: number, h: number, k: string) => { c.fillStyle = k; c.fillRect(x, y, w, h); };
    rule(LEFT - 2, 0, 8, H, '#0c0c0d'); rule(LEFT, 0, 4, H, '#8d6540'); rule(0, HEAD - 6, LEFT, 6, '#0c0c0d'); rule(0, HEAD - 4, LEFT, 3, '#8d6540');
    c.textBaseline = 'middle'; c.font = '600 66px "Grenze Gotisch", Georgia, serif'; c.textAlign = 'right'; const lg = c.createLinearGradient(0, 20, 0, 74); lg.addColorStop(0, '#fbe3a4'); lg.addColorStop(1, '#b57f35'); c.fillStyle = lg; c.fillText('ESUR', LEFT - 30, 44);
    c.textAlign = 'left'; c.font = '700 44px Aleo, Georgia, serif'; c.fillStyle = this.col('ink'); c.fillText('Armées en jeu', LEFT + 44, 62);
  }
  private clip(text: string, max: number) { const c = this.c; if (c.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t.trimEnd() + '…'; }

  draw(t: number) {
    const c = this.c, L = this.line, S = L.story, n = L.at(t), body = '"Barlow Semi Condensed", system-ui, sans-serif', s = this.s;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.drawImage(this.back, 0, 0);
    c.drawImage(this.map.shot(sceneOf(L, t, -1), L.effects(t)), 0, Math.round(HEAD * s));
    c.setTransform(s, 0, 0, s, 0, 0); c.textBaseline = 'middle'; c.textAlign = 'left';
    const head = headOf(L, t); c.font = '700 44px Aleo, Georgia, serif'; c.fillStyle = this.col('ink'); c.fillText(head.turn, 34, 45); const w = c.measureText(head.turn).width;
    c.font = `500 33px ${body}`; c.fillStyle = this.col('dim'); c.fillText(this.clip(head.map, LEFT - w - 260), 34 + w + 26, 47);
    this.table(n, L.bars(t));
    if (finished(L, t)) this.winner(Math.min(1, (t - (L.shots.at(-1)?.hit ?? 0) - 350) / 250));
  }
  private table(n: number, bars: number[]) {
    const c = this.c, st = this.line.story.stats(n), lead = this.line.story.leader(n), P = st.length, body = '"Barlow Semi Condensed", system-ui, sans-serif', x = LEFT + 40, w = W - x - 40, gap = 16, h = Math.min(222, (H - 122 - gap * P) / P), max = Math.max(1, ...bars);
    st.forEach((q, p) => {
      const y = 112 + p * (h + gap), seat = this.f.seats[p], dead = !q.armies && !this.line.story.state(n).owner.includes(p), col = this.col('p' + p); c.globalAlpha = dead ? 0.45 : 1;
      c.fillStyle = '#101316'; c.beginPath(); c.roundRect(x, y, w, h, 10); c.fill(); c.fillStyle = col; c.beginPath(); c.roundRect(x, y, 12, h, [10, 0, 0, 10]); c.fill();
      const ic = this.icons[p], tx = x + (ic ? 112 : 34), y1 = y + h * 0.2; if (ic) { c.save(); c.beginPath(); c.roundRect(x + 28, y + 14, 68, 68, 9); c.clip(); c.drawImage(ic, x + 28, y + 14, 68, 68); c.restore(); }
      c.font = `700 62px ${body}`; c.textAlign = 'right'; c.fillStyle = '#fff6df'; const num = String(q.armies); c.fillText(num, x + w - 22, y + h * 0.27); const nw = Math.max(70, c.measureText(num).width);
      if (p === lead) this.crown(x + w - 22 - nw - 44, y + h * 0.26);
      const room = x + w - 22 - nw - 78 - tx, folk = seat.faction === 'aucun' ? '' : FACTIONS[seat.faction].name;
      c.textAlign = 'left'; c.fillStyle = '#fff6df'; for (let z = 40; z >= 27; z--) { c.font = `700 ${z}px ${body}`; if (c.measureText(seat.name).width <= room) break; } c.fillText(this.clip(seat.name, room), tx, folk ? y1 : y + h * 0.27);
      if (folk) { c.font = `500 26px ${body}`; c.fillStyle = this.col('dim'); c.fillText(this.clip(folk, room), tx, y1 + 35); }
      const by = y + h * 0.51, bh = Math.min(26, h * 0.13), bx = x + 28, bw = w - 50; c.fillStyle = '#2b2f34'; c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.fill();
      const len = (bw * bars[p]) / max; if (len > 0.5) { c.save(); c.beginPath(); c.roundRect(bx, by, bw, bh, bh / 2); c.clip(); c.fillStyle = col; c.fillRect(bx, by, len, bh); c.restore(); }
      ([['Attaques', q.attacks], ['Pertes', q.lost], ['Renforts', q.gained]] as const).forEach(([label, v], i) => {
        const cx = bx + (bw * i) / 3, cy = y + h * 0.82; c.font = `500 26px ${body}`; c.fillStyle = this.col('dim'); c.fillText(label, cx, cy); const lw = c.measureText(label).width; c.font = `700 32px ${body}`; c.fillStyle = this.col('ink'); c.fillText(String(v), cx + lw + 10, cy - 1);
      });
    });
    c.globalAlpha = 1;
  }
  private crown(x: number, y: number) {
    const c = this.c; c.beginPath(); [[-21, -13], [-10, -2], [0, -19], [10, -2], [21, -13], [16, 15], [-16, 15]].forEach(([a, b], i) => (i ? c.lineTo(x + a, y + b) : c.moveTo(x + a, y + b))); c.closePath(); c.fillStyle = '#ffd34d'; c.fill(); c.lineWidth = 2.5; c.strokeStyle = '#5b3d08'; c.lineJoin = 'round'; c.stroke();
  }
  private winner(a: number) {
    const c = this.c, w = this.f.winner, y = H - 104; c.globalAlpha = a; c.fillStyle = '#101316eb'; c.fillRect(0, y, LEFT - 2, 104); c.fillStyle = this.col('p' + w); c.fillRect(0, y, LEFT - 2, 6);
    c.textAlign = 'center'; c.font = '700 54px Aleo, Georgia, serif'; c.fillStyle = '#fff6df'; c.fillText(this.clip(`${this.f.seats[w].name} l’emporte`, LEFT - 80), LEFT / 2, y + 57); c.globalAlpha = 1;
  }
  destroy() { this.map.destroy(); this.canvas.width = this.back.width = 0; }
}
