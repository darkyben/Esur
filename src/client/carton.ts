import type { Look } from '../engine/look';
import { bannerOf } from '../engine/look';
import { crestImage } from './crest';
import { h, icon, modal, toast } from './ui';

/** Les images à partager d'un clan : fer, bronze et or, quel que soit le thème choisi, comme la vidéo du replay. */
export interface Hero extends Look { name: string; /** sa couleur dans la page */ tint: string }
interface Clan { name: string; banner?: string }
/** Un record, une anecdote ou un duel : `value` en grand, sinon la phrase prend la place. */
export interface Card { over: string; title: string; value?: string; unit?: string; text: string; foot: string; people: Hero[] }
export interface Sheet { sub: string; tiles: [string, string][]; duel?: { a: Hero; b: Hero; note: string; label: string }; rows: { title: string; value: string; unit: string; who: string; people: Hero[] }[]; quote?: { title: string; text: string } }

const BODY = '"Barlow Semi Condensed", system-ui, sans-serif', SERIF = 'Aleo, Georgia, serif', INK = '#f7ecd2', DIM = '#c3b8a2', GOLD = '#efc26a';
type Ctx = CanvasRenderingContext2D;
const picture = async (src: string) => { const i = new Image(); i.src = src; try { await i.decode(); return i; } catch { return null; } };

class Board {
  el = document.createElement('canvas'); c: Ctx;
  constructor(public W: number, public H: number) { this.el.width = W; this.el.height = H; this.c = this.el.getContext('2d', { alpha: false })!; this.c.textBaseline = 'alphabetic'; this.frame(); }
  private frame() {
    const { c, W, H } = this, g = c.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, '#2d3238'); g.addColorStop(1, '#15181b'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.strokeStyle = '#0b0c0e'; c.lineWidth = 28; c.strokeRect(0, 0, W, H); const b = c.createLinearGradient(0, 0, W, H); b.addColorStop(0, '#b98a58'); b.addColorStop(0.5, '#6d4a2c'); b.addColorStop(1, '#a87a4b'); c.strokeStyle = b; c.lineWidth = 6; c.strokeRect(17, 17, W - 34, H - 34);
    for (const [x, y] of [[17, 17], [W - 17, 17], [17, H - 17], [W - 17, H - 17]]) { c.beginPath(); c.arc(x, y, 12, 0, 7); c.fillStyle = '#b98a58'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#1a120a'; c.stroke(); }
  }
  font(size: number, bold = true, serif = false) { this.c.font = `${bold ? 700 : 500} ${size}px ${serif ? SERIF : BODY}`; }
  /** Une ligne, rétrécie puis coupée pour tenir dans `max`. Rend sa largeur. */
  line(text: string, x: number, y: number, max: number, o: { size: number; min?: number; bold?: boolean; serif?: boolean; color?: string; align?: CanvasTextAlign }) {
    const c = this.c; let z = o.size, t = text; this.font(z, o.bold ?? true, o.serif); while (z > (o.min ?? o.size * 0.7) && c.measureText(t).width > max) this.font(--z, o.bold ?? true, o.serif);
    while (t.length > 1 && c.measureText(t).width > max) t = t.replace(/…$/, '').slice(0, -1).trimEnd() + '…';
    c.textAlign = o.align ?? 'left'; c.fillStyle = o.color ?? INK; c.fillText(t, x, y); return c.measureText(t).width;
  }
  wrap(text: string, max: number) { const c = this.c, out: string[] = []; let l = ''; for (const w of text.split(' ')) { const n = l ? l + ' ' + w : w; if (l && c.measureText(n).width > max) { out.push(l); l = w; } else l = n; } return [...out, l]; }
  /** Un paragraphe qui tient dans `max` sur `rows` lignes au plus. Rend sa hauteur. */
  para(text: string, x: number, y: number, max: number, o: { size: number; min: number; rows: number; color?: string; align?: CanvasTextAlign; serif?: boolean; bold?: boolean }) {
    let z = o.size, l: string[]; do { this.font(z, o.bold ?? false, o.serif); l = this.wrap(text, max); } while (l.length > o.rows && --z >= o.min);
    this.c.textAlign = o.align ?? 'left'; this.c.fillStyle = o.color ?? INK; l.forEach((t, i) => this.c.fillText(t, x, y + i * z * 1.24)); return l.length * z * 1.24;
  }
  box(x: number, y: number, w: number, h: number, fill = '#101316', edge = '#3a342d') { const c = this.c; c.beginPath(); c.roundRect(x, y, w, h, 12); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = edge; c.stroke(); }
  async face(who: Hero, x: number, y: number, size: number) { const i = await crestImage(who, who.tint, size * 2); if (i) this.c.drawImage(i, x, y, size, size); }
  async head(clan: Clan, sub: string) {
    const i = await picture(`/bannieres/${bannerOf(clan.name, clan.banner)}.webp`), hgt = 104, w = i ? (hgt * i.width) / i.height : 0; if (i) { this.c.imageSmoothingQuality = 'high'; this.c.drawImage(i, 52, 44, w, hgt); }
    const x = 52 + (w ? w + 24 : 0), g = this.c.createLinearGradient(0, 64, 0, 104); g.addColorStop(0, '#fbe3a4'); g.addColorStop(1, '#b57f35');
    this.font(40, true, true); this.c.textAlign = 'right'; this.c.fillStyle = g; this.c.fillText('LASTOMBÉ', this.W - 52, 96); const room = this.W - 52 - this.c.measureText('LASTOMBÉ').width - 30 - x;
    this.line(clan.name, x, 94, room, { size: 46, min: 28, serif: true }); this.line(sub, x, 134, this.W - 52 - x, { size: 29, min: 22, bold: false, color: DIM });
  }
}
const ready = () => Promise.all([`700 40px Aleo`, `700 40px "Barlow Semi Condensed"`, `500 40px "Barlow Semi Condensed"`].map((x) => document.fonts.load(x).catch(() => [])));

export async function cardImage(clan: Clan, k: Card): Promise<HTMLCanvasElement> {
  await ready(); const b = new Board(1200, 675), { W, H } = b; await b.head(clan, k.over);
  const two = k.people.length > 1, size = two ? 168 : 250, col = k.people.length ? 400 : 0, x = 52 + col, max = W - 52 - x;
  if (k.people.length) {
    b.box(52, 186, 356, 392); const people = k.people.slice(0, 2);
    for (const [i, p] of people.entries()) { const cx = two ? 52 + 95 + i * 166 : 230; await b.face(p, cx - size / 2, two ? 256 : 212, size); b.line(p.name, cx, two ? 476 : 530, two ? 160 : 320, { size: two ? 34 : 44, min: 22, align: 'center' }); }
  }
  let y = 232 + b.para(k.title, x, 232, max, { size: 52, min: 36, rows: 2, serif: true, bold: true });
  if (k.value) { y += 62; const w = b.line(k.value, x, y, max * 0.6, { size: 132, min: 80, color: GOLD }); if (k.unit) b.line(k.unit, x + w + 20, y, max - w - 20, { size: 46, min: 26, color: GOLD }); y += 62; } else y += 26;
  b.para(k.text, x, y, max, { size: k.value ? 36 : 46, min: 26, rows: k.value ? 3 : 5 });
  b.line(k.foot, 52, H - 48, W - 104, { size: 28, min: 20, bold: false, color: DIM }); return b.el;
}

export async function sheetImage(clan: Clan, k: Sheet): Promise<HTMLCanvasElement> {
  await ready(); const W = 1080, ROW = 112, body = k.rows.length * ROW, H = 176 + 128 + (k.duel ? 254 : 0) + (k.rows.length ? 70 + body : 0) + (k.quote ? 186 : 0) + 56, b = new Board(W, H); await b.head(clan, k.sub);
  let y = 176; const tw = (W - 104 - 18 * (k.tiles.length - 1)) / k.tiles.length;
  k.tiles.forEach(([n, l], i) => { const x = 52 + i * (tw + 18); b.box(x, y, tw, 104); b.line(n, x + tw / 2, y + 54, tw - 20, { size: 50, min: 30, align: 'center' }); b.line(l, x + tw / 2, y + 88, tw - 16, { size: 26, min: 18, bold: false, color: DIM, align: 'center' }); }); y += 128;
  if (k.duel) {
    const d = k.duel; b.box(52, y, W - 104, 230); b.line('Rivalité n° 1', W / 2, y + 44, 400, { size: 34, serif: true, align: 'center' }); await b.face(d.a, 92, y + 22, 136); await b.face(d.b, W - 92 - 136, y + 22, 136);
    b.line(d.a.name, 160, y + 200, 200, { size: 36, min: 22, align: 'center' }); b.line(d.b.name, W - 160, y + 200, 200, { size: 36, min: 22, align: 'center' });
    b.line(d.note, W / 2, y + 138, 300, { size: 96, color: GOLD, align: 'center' }); b.line('sur 100', W / 2, y + 170, 300, { size: 26, bold: false, color: DIM, align: 'center' }); b.line(d.label, W / 2, y + 210, W - 560, { size: 34, min: 22, align: 'center' }); y += 254;
  }
  if (k.rows.length) {
    b.line('Les records', 52, y + 40, 600, { size: 42, serif: true }); y += 70;
    for (const r of k.rows) {
      const c = b.c; c.fillStyle = '#ffffff14'; c.fillRect(52, y - 8, W - 104, 2); let x = 52; for (const p of r.people.slice(0, 2)) { await b.face(p, x, y + 10, 78); x += 74; } x = 52 + 172;
      b.line(r.title, x, y + 44, 500, { size: 36, min: 26 }); b.line(r.who, x, y + 80, 500, { size: 27, min: 20, bold: false, color: DIM });
      b.line(r.value, W - 52, y + 52, 260, { size: 58, min: 34, color: GOLD, align: 'right' }); b.line(r.unit, W - 52, y + 84, 280, { size: 25, min: 18, bold: false, color: DIM, align: 'right' }); y += ROW;
    }
  }
  if (k.quote) { b.box(52, y + 6, W - 104, 164, '#1d1a14', '#8d6540'); b.line(k.quote.title, 80, y + 54, W - 160, { size: 34, serif: true, color: GOLD }); b.para(k.quote.text, 80, y + 98, W - 160, { size: 31, min: 24, rows: 2 }); }
  return b.el;
}

/** Montre l'image, puis propose de la copier, de la partager ou de la télécharger. */
export async function shareImage(title: string, file: string, draw: () => Promise<HTMLCanvasElement>) {
  const box = h('div', { class: 'stack carton' }, h('p', { role: 'status' }, 'Création de l’image…')); modal(title, box);
  try {
    const el = await draw(), blob = await new Promise<Blob>((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error('image vide'))), 'image/png')); if (!box.isConnected) return;
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', title);
    const coarse = matchMedia('(pointer: coarse)').matches, img = new File([blob], file + '.png', { type: 'image/png' }), main = (on: unknown) => 'btn' + (on ? ' primary' : '');
    const copy = 'ClipboardItem' in window && !!navigator.clipboard?.write && h('button', { class: main(!coarse), onclick: () => navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => toast('Image copiée, colle-la dans Discord'), () => toast('Copie impossible, télécharge l’image')) }, 'Copier l’image');
    const share = navigator.canShare?.({ files: [img] }) && h('button', { class: main(coarse), onclick: () => navigator.share({ files: [img] }).catch((e) => { if (e.name !== 'AbortError') toast('Partage impossible, télécharge l’image'); }) }, icon('share', 18), 'Partager');
    const down = h('button', { class: main(!copy && !share), onclick: () => { const url = URL.createObjectURL(blob); h('a', { href: url, download: img.name }).click(); setTimeout(() => URL.revokeObjectURL(url), 10000); } }, 'Télécharger');
    box.replaceChildren(el, h('div', { class: 'row wrap' }, ...(coarse ? [share, copy, down] : [copy, share, down])));
  } catch (e) { console.error(e); box.replaceChildren(h('p', {}, 'L’image n’a pas pu être créée. Ferme cette fenêtre et réessaie.')); }
}
