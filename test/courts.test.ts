import { expect, it } from 'vitest';
import { FOLK_SHORT } from '../src/client/courts';
import { FACTIONS, type FactionId } from '../src/engine/engine';

const numbers = (s: string) => s.match(/\d+(?:,\d+)?/g) ?? [];
it('le résumé d’un peuple ne cite que des chiffres de sa description', () => {
  for (const [f, short] of Object.entries(FOLK_SHORT)) for (const n of numbers(short)) expect(numbers(FACTIONS[f as FactionId].desc), `${f} : corrige src/client/courts.ts, « ${short} »`).toContain(n);
});
it('chaque résumé tient sur une ligne de téléphone', () => {
  for (const [f, short] of Object.entries(FOLK_SHORT)) expect(short.length, f).toBeLessThanOrEqual(54);
});
