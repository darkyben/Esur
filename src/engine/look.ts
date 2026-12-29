import { BANNERS } from './bannieres';
import { CRESTS } from './blasons';

/** Les couleurs qu'un joueur peut préférer. Toutes se distinguent entre elles, des neutres, du brouillard et de la mer (voir test/look.test.ts). */
export const COLORS = {
  rouge: { name: 'Rouge', hex: '#cf3f36' }, orange: { name: 'Orange', hex: '#ec7220' }, or: { name: 'Or', hex: '#e8b62c' }, vert: { name: 'Vert', hex: '#55b02f' }, turquoise: { name: 'Turquoise', hex: '#1fa595' },
  ciel: { name: 'Bleu ciel', hex: '#6ccdf5' }, bleu: { name: 'Bleu', hex: '#3d84d9' }, indigo: { name: 'Indigo', hex: '#4f49c4' }, violet: { name: 'Violet', hex: '#9b5fd0' }, rose: { name: 'Rose', hex: '#ee7ab8' },
} as const;
export type ColorId = keyof typeof COLORS;
/** L'apparence choisie par un joueur. Rien n'est obligatoire : sans choix, le blason vient du nom et la couleur de la place. */
export interface Look { crest?: string; color?: ColorId }
/** Couleurs des places, dans l'ordre, quand personne n'a de préférence. */
export const SEAT_COLORS: ColorId[] = ['rouge', 'or', 'bleu', 'violet', 'turquoise'];

export const isColor = (c: unknown): c is ColorId => typeof c === 'string' && Object.hasOwn(COLORS, c);
/** Anciens écus gris sans équivalent direct parmi les classiques. */
const HEIRS: Record<string, string> = { cavalier: 'cheval', belier: 'taureau', fauve: 'lion', 'double-hache': 'hache', chevron: 'chevrons', bandes: 'bande' };
/** Un blason toujours proposé. Les écus gris (`t-…`), retirés à la demande de ben, deviennent leur version peinte quand elle existe. */
const currentCrest = (c: unknown): string | undefined => {
  if (typeof c !== 'string') return; const old = c.startsWith('t-') ? c.slice(2) : null, id = old === null ? c : 'c-' + (HEIRS[old] ?? old);
  return Object.hasOwn(CRESTS, id) ? id : undefined;
};
/** Ne garde que des choix connus, quelle que soit leur provenance. */
export const cleanLook = (l: { crest?: unknown; color?: unknown } | null | undefined): Look => ({
  ...(currentCrest(l?.crest) ? { crest: currentCrest(l?.crest) } : {}), ...(isColor(l?.color) ? { color: l.color } : {}),
});

const BOT_CRESTS: Record<string, string> = { Morgane: 'c-lune', 'Gwenc’hlan': 'c-serpent', Nominoë: 'c-couronne', Dahut: 'c-vagues', Merlin: 'c-etoile' };
const CLASSIC = Object.keys(CRESTS).filter((c) => c.startsWith('c-'));
function fromName(name: string, ids: string[]): string { let k = 7; for (const c of name) k = (k * 31 + c.codePointAt(0)!) >>> 0; return ids[k % ids.length]; }
/** Le blason à montrer : celui du joueur ou, s'il n'a rien choisi, un blason tiré de son nom, toujours le même. */
export function crestOf(name: string, crest?: string): string {
  const mine = currentCrest(crest); if (mine) return mine;
  const n = name.replace(/ \(IA\)$/, ''); return BOT_CRESTS[n] ?? fromName(n, CLASSIC);
}
const BANNER_IDS = Object.keys(BANNERS);
/** La bannière d'un clan : la sienne, sinon une bannière tirée de son nom, toujours la même. */
export const bannerOf = (clan: string, banner?: string): string => (banner && Object.hasOwn(BANNERS, banner) ? banner : fromName(clan, BANNER_IDS));

type Lab = [number, number, number];
/** Écart perçu entre deux couleurs (OKLab). */
const lab = (hex: string): Lab => {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
export const contrast = (a: string, b: string) => { const x = lab(a), y = lab(b); return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]); };

/**
 * Une couleur par place, toutes différentes. Chacun reçoit sa préférée ; si deux joueurs veulent la même, le premier arrivé la garde.
 * Les autres reçoivent la couleur habituelle de leur place si elle tranche avec celles déjà données, sinon la libre qui tranche le plus.
 */
export function assignColors(wanted: (ColorId | undefined)[]): ColorId[] {
  const out: (ColorId | undefined)[] = wanted.map((c, i) => (c && wanted.indexOf(c) === i ? c : undefined));
  const gap = (c: ColorId) => Math.min(Infinity, ...out.flatMap((o) => (o ? [contrast(COLORS[o].hex, COLORS[c].hex)] : [])));
  out.forEach((o, i) => {
    if (o) return; const usual = SEAT_COLORS[i];
    out[i] = usual && gap(usual) >= 0.14 ? usual : (Object.keys(COLORS) as ColorId[]).reduce((a, b) => (gap(b) > gap(a) ? b : a));
  });
  return out as ColorId[];
}
/** La place `i` change de couleur en cours de partie. Une IA cède la sienne en échange ; un autre joueur garde la sienne, et rien ne bouge. */
export function recolor(colors: ColorId[], i: number, want: ColorId | undefined, bot: (i: number) => boolean): ColorId[] {
  const at = want ? colors.indexOf(want) : i; if (at === i || (at >= 0 && !bot(at))) return colors;
  return colors.map((c, k) => (k === i ? want! : k === at ? colors[i] : c));
}
