import { CLAN_NAME, MAX_SEATS, cleanClan, type Clan, type ClanInvite, type ClanMember, type Clans } from '../engine/protocol';
import { banner, bannerPicker } from './banner';
import { crest } from './crest';
import { friendsPage, getFriends } from './friends';
import { playerPage } from './player';
import { auth, type Host } from './profile';
import { clanStatsPage } from './clanstats';
import { api } from './session';
import { h, icon, modal, plural, toast } from './ui';

const fail = (e: unknown) => toast((e as Error).message);
export const getClans = () => api<Clans & { requests: number }>('/clans');
type Flag = { name: string; banner?: string };

/** Nom et blason, pour créer un clan ou le modifier. */
function form(title: string, action: string, start: Flag, run: (v: { name: string; banner?: string }) => Promise<void>) {
  const name = h('input', { type: 'text', maxlength: CLAN_NAME, required: true, autocomplete: 'off', value: start.name }) as HTMLInputElement, btn = h('button', { class: 'btn primary' }, action), pick = bannerPicker(start.banner, () => cleanClan(name.value));
  name.addEventListener('input', pick.show);
  const close = modal(title, h('form', { class: 'stack', onsubmit: async (e: Event) => { e.preventDefault(); if (btn.disabled) return; btn.disabled = true; try { await run({ name: name.value, banner: pick.value() }); close(); } catch (x) { fail(x); btn.disabled = false; } } },
    h('label', { class: 'field' }, h('span', { class: 'label' }, 'Nom du clan'), name), pick.el, btn), []);
  name.focus();
}
const back = (run: () => void) => h('button', { class: 'ib', 'aria-label': 'Retour', onclick: run }, icon('back'));
/** Amis et clans se partagent une entrée du menu sur téléphone : ces onglets passent de l'un à l'autre. */
export const socialTabs = (host: Host, on: 'amis' | 'clans', friends: () => void) => h('div', { class: 'seg', role: 'group', 'aria-label': 'Amis ou clans' },
  ([['amis', 'Amis', friends], ['clans', 'Clans', () => openClans(host)]] as const).map(([k, l, run]) => h('button', { type: 'button', class: k === on ? 'on' : '', 'aria-pressed': String(k === on), onclick: () => { if (k !== on) run(); } }, l)));

export const openClans = (host: Host) => { host.go('/clans'); void clansPage(host); };
export const openClan = (host: Host, id: string) => { host.go('/clan/' + id); void clanPage(host, id); };
export const openClanStats = (host: Host, id: string, push = true) => { if (push) host.go(`/clan/${id}/stats`); void clanStatsPage(host, id, () => openClan(host, id)); };
/** Une invitation reçue, avec ses deux réponses. */
export function clanInvite(host: Host, x: ClanInvite, gone: () => void) {
  return h('div', { class: 'form invite' }, h('div', { class: 'pic' }, banner(x, 52), h('p', {}, h('strong', {}, `${x.by} t’invite dans le clan ${x.name}`), h('small', {}, plural(x.members, 'membre')))),
    h('div', { class: 'row' }, h('button', { class: 'btn', onclick: async () => { try { await api(`/clans/${x.id}/invite`, 'DELETE'); gone(); } catch (e) { fail(e); } } }, 'Refuser'),
      h('button', { class: 'btn primary', onclick: async () => { try { await api(`/clans/${x.id}/join`, 'POST', {}); toast(`Te voilà dans le clan ${x.name}`); openClan(host, x.id); } catch (e) { fail(e); } } }, 'Rejoindre')));
}
export const clanRow = (host: Host, c: Clan) => h('button', { class: 'gamerow', onclick: () => openClan(host, c.id) }, banner(c, 42), h('span', { class: 'grow' }, h('strong', {}, c.name), h('small', {}, c.members.map((m) => (m.me ? 'toi' : m.name)).join(', '))), icon('next', 16));

function newClan(host: Host) {
  if (!host.me()?.account) return auth(host, () => { openClans(host); if (host.me()?.account) newClan(host); }, 'register');
  form('Créer un clan', 'Créer le clan', { name: '' }, async (v) => { const c = await api<Clan>('/clans', 'POST', v); openClan(host, c.id); toast('Clan créé. Invite maintenant tes amis.'); });
}
/** Mes clans et mes invitations. */
export async function clansPage(host: Host) {
  if (!host.me()) return host.home();
  const root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…'));
  host.shell(h('div', { class: 'row' }, back(() => { host.go('/'); host.home(); }), h('h1', { class: 'sub grow' }, 'Clans')), socialTabs(host, 'clans', () => { host.go('/amis'); void friendsPage(host); }), root);
  const load = async () => {
    const r = await getClans(); host.setRequests(r.requests); if (!root.isConnected) return;
    root.replaceChildren(...r.invites.map((x) => clanInvite(host, x, () => void load().catch(fail))),
      ...(r.clans.length ? [h('div', { class: 'games' }, r.clans.map((c) => clanRow(host, c)))] : [h('div', { class: 'form' }, h('p', {}, 'Tu n’as pas encore de clan. Crées-en un, choisis son blason et invite tes amis : vous pourrez lancer une partie avec tout le clan en un clic.'))]),
      h('button', { class: 'btn primary big', onclick: () => newClan(host) }, 'Créer un clan'));
  };
  try { await load(); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message)); }
}
/** Lien d'un clan : un admin l'a envoyé, on entre tout de suite. */
export async function joinClan(host: Host, link: string) {
  try { const c = await api<Clan>('/clans/join', 'POST', { link }); toast(`Te voilà dans le clan ${c.name}`); openClan(host, c.id); } catch (e) { fail(e); openClans(host); }
}
async function share(c: Clan) {
  const url = `${location.origin}/clan/rejoindre/${c.link}`;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'LASTOMBÉ', text: `Rejoins le clan ${c.name} sur LASTOMBÉ`, url }); else { await navigator.clipboard.writeText(url); toast('Lien copié'); } }
  catch (e) { if ((e as Error).name !== 'AbortError') modal('Lien du clan', h('p', { class: 'selectable' }, url)); }
}

/** La page d'un clan : ses membres et, pour ses admins, sa gestion. */
export async function clanPage(host: Host, id: string) {
  if (!host.me()) return host.home();
  const root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…')), url = '/clans/' + id;
  host.shell(h('div', { class: 'row' }, back(() => openClans(host)), h('h1', { class: 'sub grow' }, 'Clan')), root);
  const act = async (path: string, method: string, body?: unknown, done?: string) => { try { const c = await api<Clan>(url + path, method, body); if (done) toast(done); if (root.isConnected) draw(c); } catch (e) { fail(e); } };
  const manage = (m: ClanMember) => { const close = modal(m.name, h('div', { class: 'stack' },
    h('button', { class: 'btn', onclick: () => { close(); void act('/members/' + m.id, 'PUT', { admin: !m.admin }, m.admin ? `${m.name} n’est plus admin` : `${m.name} est admin`); } }, m.admin ? 'Retirer des admins' : 'Nommer admin'),
    h('button', { class: 'btn danger', onclick: () => { close(); void act('/members/' + m.id, 'DELETE', undefined, `${m.name} n’est plus dans le clan`); } }, 'Retirer du clan'))); };
  const ask = (c: Clan) => {
    const chosen = new Set<string>(), list = h('div', { class: 'people pickers' }, h('p', { class: 'note' }, 'Chargement…')), name = h('input', { type: 'text', maxlength: 24, autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Identifiant du joueur', placeholder: 'Identifiant' }) as HTMLInputElement;
    const btn = h('button', { class: 'btn primary', disabled: true, onclick: () => { close(); void act('/invite', 'POST', { ids: [...chosen] }, chosen.size > 1 ? 'Invitations envoyées' : 'Invitation envoyée'); } }, 'Inviter');
    const close = modal('Inviter dans le clan', h('div', { class: 'stack' }, h('span', { class: 'label' }, 'Mes amis'), list, btn,
      h('span', { class: 'label' }, 'Ou un autre joueur, par son identifiant'), h('form', { class: 'row', onsubmit: (e: Event) => { e.preventDefault(); const n = name.value.trim(); if (!n) return; close(); void act('/invite', 'POST', { name: n }, `Invitation envoyée à ${n}`); } }, name, h('button', { class: 'btn' }, 'Inviter')),
      h('button', { class: 'btn', onclick: () => share(c) }, icon('share'), 'Envoyer le lien du clan'), h('p', { class: 'note' }, 'Toute personne qui ouvre ce lien entre dans le clan, même sans compte.')), []);
    getFriends().then((f) => {
      const known = new Set([...c.members, ...(c.invited ?? [])].map((x) => x.id)), free = f.friends.filter((x) => !known.has(x.id)); btn.hidden = !free.length;
      list.replaceChildren(...(free.length ? free.map((x) => { const i = h('input', { type: 'checkbox', onchange: () => { i.checked ? chosen.add(x.id) : chosen.delete(x.id); btn.disabled = !chosen.size; } }) as HTMLInputElement; return h('label', { class: 'check' }, i, crest(x, 28, true), h('span', {}, x.name)); }) : [h('p', { class: 'note' }, f.friends.length ? 'Tous tes amis sont déjà dans le clan ou invités.' : 'Pas encore d’amis dans ta liste.')]));
    }, (e) => list.replaceChildren(h('p', { class: 'note' }, (e as Error).message)));
  };
  const draw = (c: Clan) => {
    const alone = c.members.length === 1;
    root.replaceChildren(
      h('section', { class: 'form idcard' }, banner(c, 84), h('div', { class: 'grow' }, h('strong', {}, c.name), h('small', {}, plural(c.members.length, 'membre')), h('small', {}, `Depuis le ${new Date(c.since).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}`)),
        c.admin && h('div', { class: 'row wrap' }, h('button', { class: 'btn primary', onclick: () => ask(c) }, icon('user'), 'Inviter'), h('button', { class: 'btn', onclick: () => form('Modifier le clan', 'Enregistrer', c, async (v) => { const n = await api<Clan>(url, 'PUT', v); toast('Clan modifié'); draw(n); }) }, 'Changer le nom ou le blason'))),
      ...(c.member ? [h('button', { class: 'btn primary big', onclick: () => openClanStats(host, id) }, icon('list'), 'Statistiques et rivalités')] : []),
      h('section', { class: 'form' }, h('h2', {}, 'Membres'), h('ul', { class: 'people' }, c.members.map((m) => h('li', {}, h('span', { class: 'grow' }, m.account ? h('button', { class: 'who-link', onclick: () => { host.go('/joueur/' + m.id); void playerPage(host, m.id, () => openClan(host, id)); } }, crest(m, 36, true), h('span', {}, m.name)) : h('span', { class: 'withcrest' }, crest(m, 36, true), h('strong', {}, m.name)), h('small', { class: 'under' }, [m.me && 'toi', m.admin && 'admin', !m.account && 'sans compte'].filter(Boolean).join(', '))), c.admin && !m.me && h('button', { class: 'btn small', 'aria-label': `Gérer ${m.name}`, onclick: () => manage(m) }, 'Gérer')))),
        c.member && !c.admin && h('p', { class: 'note' }, 'Seuls les admins invitent des joueurs et changent le nom ou le blason.')),
      ...(c.invited?.length ? [h('section', { class: 'form' }, h('h2', {}, 'Invitations sans réponse'), h('ul', { class: 'people' }, c.invited.map((x) => h('li', {}, crest(x, 36, true), h('span', { class: 'grow' }, h('strong', {}, x.name)), h('button', { class: 'btn small', onclick: () => act('/members/' + x.id, 'DELETE') }, 'Annuler')))))] : []),
      ...(c.member ? [h('button', { class: 'btn link', onclick: () => modal(alone ? 'Supprimer le clan ?' : 'Quitter le clan ?', alone ? 'Tu en es le seul membre : il disparaîtra.' : 'Il te faudra une nouvelle invitation pour revenir.', [{ label: alone ? 'Supprimer' : 'Quitter', run: async () => { try { await api(url + '/leave', 'POST', {}); openClans(host); } catch (e) { fail(e); } } }, { label: 'Rester', primary: true }]) }, alone ? 'Supprimer le clan' : 'Quitter le clan')] : []));
  };
  try { draw(await api<Clan>(url)); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message)); }
}

/** Joueurs à cocher pour une partie : amis et membres de mes clans, et chaque clan entier en un clic. `taken` : ceux qui y sont déjà. */
export function picker(chosen: Set<string>, max: number, changed: () => void, empty: any, taken: string[] = []) {
  const box = h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Chargement…'));
  Promise.all([getFriends(), getClans()]).then(([f, { clans }]) => {
    const free = (x: { name: string }) => !taken.includes(x.name), mates = clans.map((c) => ({ c, ids: c.members.filter((m) => !m.me && free(m)).map((m) => m.id) })).filter((x) => x.ids.length);
    const list = [...new Map([...f.friends, ...clans.flatMap((c) => c.members.filter((m) => !m.me))].filter(free).map((x) => [x.id, x])).values()]; if (!list.length) return box.replaceChildren(empty);
    const rows = list.map((x) => { const i = h('input', { type: 'checkbox', onchange: () => { i.checked ? chosen.add(x.id) : chosen.delete(x.id); draw(); } }) as HTMLInputElement; return { id: x.id, i, el: h('label', { class: 'check' }, i, crest(x, 28, true), h('span', {}, x.name)) }; });
    const whole = mates.map(({ c, ids }) => { const all = () => ids.every((id) => chosen.has(id)), el = h('button', { type: 'button', class: 'btn clan-all', onclick: () => { const on = all(); for (const id of ids) on ? chosen.delete(id) : chosen.add(id); draw(); } }, banner(c, 30), h('span', {}, clans.length > 1 ? `Inviter ${c.name}` : `Inviter mon clan ${c.name}`)); return { el, all }; });
    const over = h('p', { class: 'note' }, `Une partie compte ${MAX_SEATS} joueurs au maximum : les premiers à répondre jouent.`);
    // Un clan peut dépasser le nombre de places : une invitation n'en réserve pas.
    const draw = () => { rows.forEach(({ id, i }) => { i.checked = chosen.has(id); i.disabled = !i.checked && chosen.size >= max; }); whole.forEach(({ el, all }) => { el.classList.toggle('on', all()); el.setAttribute('aria-pressed', String(all())); }); over.hidden = chosen.size <= max; changed(); };
    box.replaceChildren(...whole.map((x) => x.el), h('div', { class: 'people pickers' }, rows.map((r) => r.el)), over); draw();
  }, (e) => box.replaceChildren(h('p', { class: 'note' }, (e as Error).message)));
  return box;
}
