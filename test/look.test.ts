import { existsSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BANNERS, BANNER_THEMES } from '../src/engine/bannieres';
import { CRESTS, CREST_THEMES } from '../src/engine/blasons';
import { COLORS, assignColors, bannerOf, cleanLook, contrast, crestOf, recolor, type ColorId } from '../src/engine/look';
import { BOT_NAMES } from '../src/engine/protocol';

const ids = Object.keys(COLORS) as ColorId[];
it('les couleurs se distinguent entre elles et du décor', () => {
  for (const a of ids) {
    for (const b of ids) if (a !== b) expect(contrast(COLORS[a].hex, COLORS[b].hex), `${a} / ${b}`).toBeGreaterThan(0.12);
    for (const d of ['#8b8a6c', '#37423f', '#1a4450', '#0e2a33']) expect(contrast(COLORS[a].hex, d), `${a} / ${d}`).toBeGreaterThan(0.11);
  }
});
it('chacun reçoit sa couleur préférée, le premier arrivé la garde', () => {
  expect(assignColors([undefined, undefined, undefined, undefined, undefined])).toEqual(['rouge', 'or', 'bleu', 'violet', 'turquoise']);
  expect(assignColors(['rose', 'vert'])).toEqual(['rose', 'vert']);
  const c = assignColors(['bleu', 'bleu', undefined, 'rouge']); expect(c[0]).toBe('bleu'); expect(c[3]).toBe('rouge');
  // Toutes les combinaisons de trois préférences : cinq couleurs différentes, préférences respectées.
  for (const a of ids) for (const b of ids) for (const d of ids) {
    const r = assignColors([a, b, d, undefined, undefined]); expect(new Set(r).size).toBe(5); expect(r[0]).toBe(a); if (b !== a) expect(r[1]).toBe(b);
  }
});
it('changer de couleur en cours de partie ne prend jamais celle d’un autre joueur', () => {
  const c: ColorId[] = ['rouge', 'or', 'bleu'], bot = (i: number) => i === 2;
  expect(recolor(c, 0, 'vert', bot)).toEqual(['vert', 'or', 'bleu']);
  expect(recolor(c, 0, 'bleu', bot)).toEqual(['bleu', 'or', 'rouge']);
  expect(recolor(c, 0, 'or', bot)).toEqual(c); expect(recolor(c, 0, undefined, bot)).toEqual(c);
});
it('un choix inconnu est ignoré, et chaque blason a son image', () => {
  expect(cleanLook({ crest: '../x', color: 'constructor' })).toEqual({}); expect(cleanLook(null)).toEqual({});
  for (const c of Object.keys(CRESTS)) expect(existsSync(`public/blasons/${c}.webp`), c).toBe(true);
  for (const n of [...BOT_NAMES, 'ben', '']) expect(CRESTS[crestOf(n)], n).toBeTruthy();
  // Les écus gris retirés : la version peinte, sinon un classique. Jamais un écu gris.
  expect(cleanLook({ crest: 't-loup' })).toEqual({ crest: 'c-loup' }); expect(crestOf('ben', 't-cavalier')).toBe('c-cheval'); expect(cleanLook({ crest: 't-plume' })).toEqual({}); expect(crestOf('ben', 't-plume')).toBe(crestOf('ben')); expect(crestOf('ben')).toMatch(/^c-/);
  expect(crestOf('ben (IA)')).toBe(crestOf('ben'));
});
it('chaque blason est rangé dans un seul thème', () => {
  expect(CREST_THEMES.flatMap(([, ids]) => ids).sort()).toEqual(Object.keys(CRESTS).sort());
});
it('chaque bannière a son image et un seul thème, et un clan en a toujours une', () => {
  const all = Object.keys(BANNERS); expect(BANNER_THEMES.flatMap(([, ids]) => ids).sort()).toEqual([...all].sort());
  for (const b of all) expect(existsSync(`public/bannieres/${b}.webp`), b).toBe(true);
  expect(bannerOf('BZH', 'b-hermines')).toBe('b-hermines'); expect(bannerOf('BZH')).toBe(bannerOf('BZH', 'constructor')); expect(BANNERS[bannerOf('')]).toBeTruthy();
});
