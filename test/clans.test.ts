import { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, it } from 'vitest';
import { Clans, type Sql } from '../src/worker/clans';
import type { Clan } from '../src/engine/protocol';

let db: DatabaseSync, clans: Clans, said: [string[], string][];
const sql: Sql = { exec: (q: string, ...a: any[]) => { if (!a.length && q.includes(';')) { db.exec(q); return { toArray: () => [] }; } const rows = db.prepare(q).all(...a); return { toArray: () => rows as any[] }; } };
const user = (id: string, name: string, account = true) => db.prepare('INSERT INTO users (id, name, login, created, pid) VALUES (?, ?, ?, 0, ?)').run(id, name, account ? name.toLowerCase() : null, 'pid-' + id);
const ok = (r: any): Clan => { expect(r.error).toBeUndefined(); return r.ok; };
const names = (c: Clan | null) => c!.members.map((m) => m.name);
beforeEach(() => {
  db = new DatabaseSync(':memory:'); said = [];
  db.exec('CREATE TABLE users (id TEXT, name TEXT, login TEXT, crest TEXT, color TEXT, created INTEGER, pid TEXT, link TEXT); CREATE TABLE friends (uid TEXT, other TEXT, since INTEGER); CREATE TABLE members (uid TEXT, code TEXT, waiting INTEGER); CREATE TABLE kv (k TEXT PRIMARY KEY, v TEXT)');
  clans = new Clans(sql, (uids, title) => { said.push([uids, title]); });
  user('a', 'Alice'); user('b', 'Bob'); user('c', 'Chloé'); user('g', 'Invité', false);
});

it('on invite, on accepte, et seuls les admins gèrent', () => {
  const c = ok(clans.create('a', '  Les   Loups ', 'b-lion')); expect(c).toMatchObject({ name: 'Les Loups', banner: 'b-lion', admin: true });
  expect(clans.join('b', { id: c.id })).toMatchObject({ status: 403 });
  ok(clans.invite(c.id, 'a', { name: 'BOB' })); expect(said).toEqual([[['b'], 'Rejoins le clan Les Loups']]);
  ok(clans.invite(c.id, 'a', { ids: ['pid-b'] })); expect(said.length).toBe(1); // déjà invité : pas de seconde notification
  expect(clans.of('b').invites).toMatchObject([{ id: c.id, by: 'Alice', members: 1 }]); expect(clans.pending('b')).toBe(1);
  const seen = ok(clans.join('b', { id: c.id })); expect(names(seen)).toEqual(['Alice', 'Bob']); expect(seen.link).toBeUndefined(); expect(seen.invited).toBeUndefined(); expect(clans.pending('b')).toBe(0);
  for (const r of [clans.edit(c.id, 'b', 'Pris', null), clans.invite(c.id, 'b', { name: 'chloé' }), clans.remove(c.id, 'b', 'pid-a'), clans.promote(c.id, 'b', 'pid-b', true)]) expect(r).toMatchObject({ status: 403 });
  expect(clans.promote(c.id, 'a', 'pid-a', false)).toMatchObject({ status: 400 });
  ok(clans.promote(c.id, 'a', 'pid-b', true)); expect(ok(clans.edit(c.id, 'b', 'Les Ours', 'inconnu')).banner).toMatch(/^b-/);
  expect(clans.view(c.id, 'c')).toMatchObject({ name: 'Les Ours', member: false, admin: false });
});
it('un joueur a plusieurs clans, et le lien fait entrer', () => {
  const x = ok(clans.create('a', 'Un', null)), y = ok(clans.create('a', 'Deux', null)); expect(clans.of('a').clans.map((c) => c.name)).toEqual(['Un', 'Deux']);
  ok(clans.join('g', { link: y.link })); expect(clans.of('g').clans.map((c) => c.id)).toEqual([y.id]); expect(clans.join('g', { link: 'faux' })).toMatchObject({ status: 404 });
  expect(clans.isMember(x.id, 'g')).toBe(false); expect(clans.cards('g')).toMatchObject([{ id: y.id, name: 'Deux', members: 2 }]);
});
it('le dernier admin parti est remplacé, un clan vide disparaît', () => {
  const c = ok(clans.create('a', 'Un', null)); ok(clans.join('b', { link: c.link })); clans.leave(c.id, 'a');
  expect(clans.view(c.id, 'b')!.admin).toBe(true); clans.leave(c.id, 'b'); expect(clans.view(c.id, 'b')).toBeNull();
});
it('un invité garde ses clans en rejoignant un compte', () => {
  const c = ok(clans.create('g', 'Un', null)); ok(clans.join('b', { link: c.link })); clans.absorb('g', 'b'); expect(clans.members(c.id)).toEqual([{ uid: 'b', admin: true }]);
});
it('BZH : les comptes présents sont admins, l’absent entre s’il est connu du clan, une seule fois', () => {
  clans.bzh(); expect(db.prepare('SELECT * FROM clans').all()).toEqual([]);
  user('d', 'Darky'); user('w', 'Will'); user('k', 'cuicui'); clans.bzh(); const id = clans.of('d').clans[0].id;
  expect(clans.of('d').clans[0]).toMatchObject({ name: 'BZH', admin: true }); expect(names(clans.view(id, 'd'))).toEqual(['cuicui', 'Darky', 'Will']); expect(clans.members(id).every((m) => m.admin)).toBe(true);
  user('x', 'Bambi'); clans.bzh(); expect(clans.isMember(id, 'x')).toBe(false); // un inconnu qui prend ce nom
  user('m', 'Bambi', false); db.exec("INSERT INTO friends VALUES ('m', 'w', 0)"); clans.bzh(); expect(clans.members(id)).toContainEqual({ uid: 'm', admin: true });
  clans.leave(id, 'm'); clans.bzh(); expect(clans.isMember(id, 'm')).toBe(false);
  for (const u of ['d', 'w', 'k']) clans.leave(id, u); clans.bzh(); expect(db.prepare('SELECT * FROM clans').all()).toEqual([]);
});
