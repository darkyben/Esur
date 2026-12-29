import { MAPS } from '../engine/engine';
import { COLORS } from '../engine/look';
import { MODE_NAMES, type PublicProfile } from '../engine/protocol';
import { banner } from './banner';
import { openClan } from './clans';
import { crest } from './crest';
import { day, outcome, statsBlock, top, type Host } from './profile';
import { rankingPage } from './ranking';
import { api } from './session';
import { h, icon, plural } from './ui';

const mapName = (id: string) => MAPS[id]?.name ?? 'Ancienne carte';

/** Profil public d'un compte, ouvert depuis le classement ou par son adresse. */
export async function playerPage(host: Host, id: string, back = () => { host.go('/classement'); void rankingPage(host); }) {
  const again = () => playerPage(host, id, back), open = (pid: string) => { host.go('/joueur/' + pid); void playerPage(host, pid, back); };
  const root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…'));
  host.shell(top('Profil du joueur', back), root); scrollTo(0, 0);
  let p: PublicProfile; try { p = await api<PublicProfile>('/players/' + id); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message), h('button', { class: 'btn', onclick: again }, 'Réessayer')); return; }
  root.replaceChildren(
    h('section', { class: 'form idcard' }, crest(p, 84, true), h('div', { class: 'grow' }, h('strong', {}, p.name), h('small', {}, p.rank === null ? 'Pas encore classé' : `N° ${p.rank} du classement`), p.color && h('small', {}, 'Couleur préférée : ' + COLORS[p.color].name.toLowerCase()), h('small', {}, `Compte depuis le ${day(p.since)}`)),
      p.me && h('p', { class: 'note' }, 'C’est toi : voici ce que les autres joueurs voient.')),
    ...(p.clans.length ? [h('div', { class: 'games' }, h('h2', {}, p.clans.length > 1 ? 'Clans' : 'Clan'), p.clans.map((c) => h('button', { class: 'gamerow', onclick: () => openClan(host, c.id) }, banner(c, 42), h('span', { class: 'grow' }, h('strong', {}, c.name), h('small', {}, plural(c.members, 'membre'))), icon('next', 16))))] : []),
    h('section', { class: 'form' }, h('h2', {}, 'Statistiques'), statsBlock(p.stats, 'Aucune partie en ligne terminée pour l’instant.', [['Carte', p.maps.map((m) => [mapName(m.map), m])]]), h('p', { class: 'note' }, 'Parties en ligne terminées, avec au moins deux joueurs.')),
    ...(p.rivals.length ? [h('section', { class: 'form' }, h('h2', {}, 'Face à face'), h('p', { class: 'note' }, `Combien de fois ${p.name} a fini devant ou derrière chacun.`), h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['Joueur', 'Parties', 'Devant', 'Derrière'].map((x) => h('th', { scope: 'col' }, x)))),
      h('tbody', {}, p.rivals.map((r) => { const who = [crest(r, 26, true), h('span', {}, r.name)]; return h('tr', {}, h('th', { scope: 'row' }, r.id ? h('button', { class: 'who-link', onclick: () => open(r.id!) }, who) : h('span', { class: 'withcrest' }, who), r.me && h('small', {}, 'toi')), h('td', {}, r.games), h('td', {}, r.wins), h('td', {}, r.losses)); }))))] : []),
    ...(p.games.length ? [h('h2', {}, 'Dernières parties'), h('div', { class: 'games' }, p.games.map((g) => h('div', { class: 'gamerow past' + (g.won ? ' won' : '') }, h('i', { class: 'th ' + g.theme }),
      h('span', { class: 'grow' }, h('strong', {}, outcome(g)), h('small', {}, 'Contre ' + g.seats.filter((x) => !x.me).map((x) => x.name).join(', ')), h('small', {}, `${day(g.ended)} · ${plural(g.turns, 'tour')} · ${mapName(g.map)} · ${MODE_NAMES[g.mode] ?? g.mode}`)))))] : []));
}
