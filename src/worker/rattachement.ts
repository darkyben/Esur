import type { Sql } from './clans';

/** Demande de ben (2026-12-30), à titre exceptionnel : Bambi a créé son compte sur un autre appareil que celui où il jouait en invité. */
const BAMBI = { code: '35QU85', name: 'bambi', account: '6d98dfae199c0619' };

/**
 * L'invité à verser dans le compte, ou null s'il n'y a rien à faire. Le compte est désigné par son identifiant public, car un pseudo se change.
 * L'invité doit être plus ancien que le compte et seul de ce nom dans la partie : au moindre doute, on ne touche à rien.
 */
export function guestToLink(sql: Sql, { code, name, account } = BAMBI): { from: string; to: string } | null {
  const to = sql.exec<{ id: string; created: number }>('SELECT id, created FROM users WHERE pid = ? AND login IS NOT NULL', account).toArray()[0]; if (!to) return null;
  const from = sql.exec<{ id: string }>('SELECT u.id FROM members m JOIN users u ON u.id = m.uid WHERE m.code = ? AND lower(u.name) = ? AND u.login IS NULL AND u.created < ?', code, name, to.created).toArray();
  return from.length === 1 ? { from: from[0].id, to: to.id } : null;
}
