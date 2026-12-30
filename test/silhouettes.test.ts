import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { titleFor } from '../src/client/suivante';
import { shapesFile } from '../tools/silhouette';

it('les silhouettes suivent les cartes (sinon : node tools/run.mjs tools/silhouettes.ts)', () => { expect(readFileSync('src/client/silhouettes.ts', 'utf8') === shapesFile()).toBe(true); });
it('le titre de l’onglet compte les parties qui attendent', () => { expect(titleFor(0)).toBe('LASTOMBÉ'); expect(titleFor(2)).toBe('(2) À toi de jouer · LASTOMBÉ'); });
