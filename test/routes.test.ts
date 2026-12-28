import { expect, it } from 'vitest';
import session from '../src/client/session.ts?raw';
import worker from '../src/worker/index.ts?raw';

it('le serveur connaît chaque action de partie envoyée par l’interface', () => {
  const calls = [...session.matchAll(/this\.act\('\/(\w+)', '([A-Z]+)'/g)].map((m) => `${m[2]} ${m[1]}`);
  expect(calls).toContain('POST faction'); expect(calls.length).toBeGreaterThan(5);
  for (const c of calls) expect(worker).toContain(`case '${c}'`);
});
