import { expect, it } from 'vitest';
import { merge, nextOf } from '../src/client/suivante';

const l = [{ code: 'CCC', deadline: null }, { code: 'BBB', deadline: 20 }, { code: 'AAA', deadline: 10 }];
it('ouvre l’échéance la plus proche, puis fait le tour de toutes les parties', () => {
  expect(nextOf(l)).toBe('AAA'); expect(nextOf(l, 'AAA')).toBe('BBB'); expect(nextOf(l, 'BBB')).toBe('CCC'); expect(nextOf(l, 'CCC')).toBe('AAA');
  expect(nextOf(l, 'ZZZ')).toBe('AAA');
});
it('ne rouvre jamais la partie déjà à l’écran', () => { expect(nextOf([])).toBeNull(); expect(nextOf([l[0]], 'CCC')).toBeNull(); });
it('la partie ouverte l’emporte sur l’annuaire', () => {
  expect(merge(l, { code: 'AAA', mine: false, deadline: 10 }).map((x) => x.code)).toEqual(['CCC', 'BBB']);
  expect(merge([], { code: 'AAA', mine: true, deadline: 10 })).toEqual([{ code: 'AAA', deadline: 10 }]);
  expect(merge(l, { code: 'AAA', deadline: 10 })).toBe(l);
});
