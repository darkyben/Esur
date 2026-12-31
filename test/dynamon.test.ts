import { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, it } from 'vitest';
import type { Sql } from '../src/worker/clans';
import { Dynamon, bearer } from '../src/worker/dynamon';

let db: DatabaseSync, dyn: Dynamon;
const sql: Sql = { exec: (q: string, ...a: any[]) => { const rows = db.prepare(q).all(...a); return { toArray: () => rows as any[] }; } };
const game = (code: string, status: string, waiting: Record<string, number>) => {
  db.prepare('INSERT OR REPLACE INTO games VALUES (?, ?)').run(code, JSON.stringify({ code, status }));
  for (const [uid, w] of Object.entries(waiting)) db.prepare('INSERT OR REPLACE INTO members VALUES (?, ?, ?)').run(uid, code, w);
};
beforeEach(() => {
  db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE games (code TEXT PRIMARY KEY, summary TEXT); CREATE TABLE members (uid TEXT, code TEXT, waiting INTEGER, PRIMARY KEY (uid, code))');
  dyn = new Dynamon(sql);
});

it('compte les tours de chacun, de zéro à plus de trente', async () => {
  const a = await dyn.create('a'), b = await dyn.create('b'); expect(await dyn.count(a)).toEqual({ ok: 0 });
  for (let i = 0; i < 35; i++) game('G' + i, 'playing', { a: 1, b: i < 2 ? 1 : 0 });
  expect(await dyn.count(a)).toEqual({ ok: 35 }); expect(await dyn.count(b)).toEqual({ ok: 2 });
  game('G0', 'playing', { a: 0, b: 1 }); expect(await dyn.count(a)).toEqual({ ok: 34 }); expect(await dyn.count(b)).toEqual({ ok: 2 });
});
it('ignore les salons et les parties finies, même avec une revanche à choisir', async () => {
  const a = await dyn.create('a'); game('S', 'lobby', { a: 1 }); game('P', 'playing', { a: 1 }); expect(await dyn.count(a)).toEqual({ ok: 1 });
  game('P', 'over', { a: 1 }); expect(await dyn.count(a)).toEqual({ ok: 0 });
});
it('un seul jeton par compte : le renouveler ou le révoquer coupe l’ancien', async () => {
  const one = await dyn.create('a'), other = await dyn.create('b'), two = await dyn.create('a'); expect(two).not.toBe(one);
  expect(await dyn.count(one)).toEqual({ status: 401 }); expect(await dyn.count(two)).toEqual({ ok: 0 });
  expect(dyn.state('a')).toMatchObject({ active: true, suffix: two.slice(-4) });
  dyn.revoke('a'); dyn.revoke('a'); expect(await dyn.count(two)).toEqual({ status: 401 }); expect(dyn.state('a')).toEqual({ active: false }); expect(await dyn.count(other)).toEqual({ ok: 0 });
});
it('ne garde jamais le jeton en clair', async () => {
  const t = await dyn.create('a'); expect(t).toMatch(/^dyn_esur_[A-Za-z0-9_-]{43}$/);
  expect(JSON.stringify(db.prepare('SELECT * FROM dynamon').all())).not.toContain(t.slice(9));
});
it('limite les lectures, puis les rouvre', async () => {
  const t = await dyn.create('a'); for (let i = 0; i < 30; i++) expect(await dyn.count(t, 1000)).toEqual({ ok: 0 });
  expect(await dyn.count(t, 31_000)).toEqual({ status: 429, retry: 30 }); expect(await dyn.count(t, 61_000)).toEqual({ ok: 0 });
});
it('ne lit que l’en-tête Bearer attendu', () => {
  const t = 'dyn_esur_' + 'x'.repeat(43); expect(bearer('Bearer ' + t)).toBe(t); expect(bearer('bearer ' + t)).toBe(t);
  for (const x of [null, '', t, 'Basic ' + t, 'Bearer ' + t + 'x', 'Bearer autre']) expect(bearer(x)).toBeNull();
});
