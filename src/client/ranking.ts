import type { Ranked } from '../engine/results';
import { auth, type Host } from './profile';
import { crest } from './crest';
import { playerPage } from './player';
import { api } from './session';
import { h, icon } from './ui';

/** Classement de tous les joueurs qui ont un compte. */
export async function rankingPage(host: Host) {
  const me = host.me(); if (!me) return host.home();
  const root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…')), again = () => rankingPage(host);
  host.shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: () => { host.go('/'); host.home(); } }, icon('back')), h('h1', { class: 'sub grow' }, 'Classement')), root);
  let players: Ranked[]; try { ({ players } = await api<{ players: Ranked[] }>('/ranking')); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message), h('button', { class: 'btn', onclick: again }, 'Réessayer')); return; }
  const row = (p: Ranked) => h('tr', { class: p.me ? 'moi' : '' }, h('td', {}, p.rank ?? '–'), h('th', { scope: 'row' }, h('button', { class: 'who-link', onclick: () => { host.go('/joueur/' + p.id); void playerPage(host, p.id!); } }, crest(p, 26, true), h('span', {}, p.name)), p.me && h('small', {}, 'toi')), h('td', {}, p.wins), h('td', {}, p.losses), h('td', {}, p.rank === null ? '–' : `${Math.round((100 * p.wins) / (p.wins + p.losses))} %`));
  root.replaceChildren(
    ...(me.account ? [] : [h('div', { class: 'form' }, h('p', {}, 'Tu joues sans compte : crée-en un pour entrer dans le classement. Tes parties déjà jouées compteront.'), h('button', { class: 'btn primary', onclick: () => auth(host, again, 'register') }, 'Créer un compte'))]),
    h('section', { class: 'form' }, players.length ? h('table', { class: 'tbl ranking' }, h('thead', {}, h('tr', {}, [['Rang', 'N°'], ['Joueur', 'Joueur'], ['Victoires', 'Vict.'], ['Défaites', 'Déf.'], ['Réussite', '%']].map(([full, short]) => h('th', { scope: 'col' }, h('span', { class: 'long' }, full), h('span', { class: 'court', 'aria-label': full }, short))))), h('tbody', {}, players.map(row))) : h('p', {}, 'Aucun compte pour l’instant.'),
      players.length > 0 && h('p', { class: 'note' }, 'Touche un joueur pour voir son profil.'),
      h('p', { class: 'note' }, 'Parties en ligne terminées, avec au moins deux joueurs. Le solo ne compte pas, et un abandon est une défaite. À victoires égales, le moins de défaites passe devant.')));
}
