import { DatabaseSync } from 'node:sqlite';
import { beforeEach, expect, it } from 'vitest';
import type { Sql } from '../src/worker/clans';
import { guestToLink } from '../src/worker/rattachement';

let db: DatabaseSync;
const sql: Sql = { exec: (q: string, ...a: any[]) => { const rows = db.prepare(q).all(...a); return { toArray: () => rows as any[] }; } };
const who = { code: 'PARTIE', name: 'bambi', account: 'pid-compte' }, find = () => guestToLink(sql, who);
const user = (id: string, name: string, login: string | null, created: number) => db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?)').run(id, name, login, created, 'pid-' + id);
const plays = (uid: string, code = 'PARTIE') => db.prepare('INSERT INTO members VALUES (?, ?)').run(uid, code);
beforeEach(() => {
  db = new DatabaseSync(':memory:'); db.exec('CREATE TABLE users (id TEXT, name TEXT, login TEXT, created INTEGER, pid TEXT); CREATE TABLE members (uid TEXT, code TEXT)');
  user('compte', 'Bambi', 'bambi', 100); user('hote', 'Darky', 'darky', 1); plays('hote');
});

it('trouve l’invité de la partie, et lui seul', () => {
  user('invite', 'Bambi', null, 50); user('ailleurs', 'Bambi', null, 50); plays('ailleurs', 'AUTRE'); expect(find()).toBeNull();
  plays('invite'); expect(find()).toEqual({ from: 'invite', to: 'compte' });
});
it('ne touche à rien au moindre doute', () => {
  user('recent', 'Bambi', null, 200); plays('recent'); expect(find()).toBeNull();
  user('un', 'Bambi', null, 50); user('deux', 'BAMBI', null, 60); plays('un'); plays('deux'); expect(find()).toBeNull();
});
it('ne fait rien sans le compte, ni une fois le lien fait', () => {
  plays('compte'); expect(find()).toBeNull();
  user('invite', 'Bambi', null, 50); plays('invite'); db.exec("DELETE FROM users WHERE id = 'compte'"); expect(find()).toBeNull();
});
