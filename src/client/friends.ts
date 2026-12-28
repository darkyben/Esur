import type { Friends, Person } from '../engine/protocol';
import type { Host } from './profile';
import { crest } from './crest';
import { api } from './session';
import { h, icon, modal, plural, toast } from './ui';

const fail = (e: unknown) => toast((e as Error).message);
export const getFriends = () => api<Friends>('/friends');

async function share(link: string) {
  const url = `${location.origin}/ami/${link}`;
  try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'LASTOMBÉ', text: 'Ajoute-moi en ami sur LASTOMBÉ', url }); else { await navigator.clipboard.writeText(url); toast('Lien copié'); } }
  catch (e) { if ((e as Error).name !== 'AbortError') modal('Ton lien d’ami', h('p', { class: 'selectable' }, url)); }
}
/** Ouvre le lien d'un joueur : la personne qui l'a envoyé a déjà dit oui. */
export async function acceptLink(host: Host, link: string) {
  try { toast(`${(await api<{ name: string }>('/friends', 'POST', { link })).name} est ton ami`); } catch (e) { fail(e); }
  host.go('/amis'); friendsPage(host);
}

export async function friendsPage(host: Host) {
  if (!host.me()) return host.home();
  const root = h('div', { class: 'stack wide' }, h('p', { class: 'note' }, 'Chargement…'));
  host.shell(h('div', { class: 'row' }, h('button', { class: 'ib', 'aria-label': 'Retour', onclick: () => { host.go('/'); host.home(); } }, icon('back')), h('h1', { class: 'sub grow' }, 'Amis')), root);
  const act = (run: () => Promise<unknown>, done?: string) => async () => { try { await run(); if (done) toast(done); await load(); } catch (e) { fail(e); } };
  const row = (who: Person, sub: string, ...actions: any[]) => h('li', {}, crest(who, 36, true), h('span', { class: 'grow' }, h('strong', {}, who.name), sub && h('small', {}, sub)), actions);
  const input = h('input', { type: 'text', maxlength: 24, required: true, autocomplete: 'off', autocapitalize: 'none', 'aria-label': 'Identifiant de ton ami', placeholder: 'Identifiant' }) as HTMLInputElement;
  const draw = (f: Friends) => root.replaceChildren(
    ...(f.incoming.length ? [h('section', { class: 'form' }, h('h2', {}, 'Demandes reçues'), h('ul', { class: 'people' }, f.incoming.map((x) => row(x, '',
      h('button', { class: 'btn small', onclick: act(() => api('/friends/' + x.id, 'DELETE')) }, 'Refuser'), h('button', { class: 'btn small primary', onclick: act(() => api('/friends', 'POST', { id: x.id }), `${x.name} est ton ami`) }, 'Accepter')))))] : []),
    h('section', { class: 'form' }, h('h2', {}, 'Ajouter un ami'),
      h('form', { class: 'row', onsubmit: (e: Event) => { e.preventDefault(); act(async () => { const r = await api<{ name: string; friend: boolean }>('/friends', 'POST', { name: input.value }); input.value = ''; toast(r.friend ? `${r.name} est ton ami` : `Demande envoyée à ${r.name}`); })(); } }, input, h('button', { class: 'btn' }, 'Ajouter')),
      h('button', { class: 'btn', onclick: () => share(f.link) }, icon('share'), 'Envoyer mon lien d’ami'), h('p', { class: 'note' }, 'Toute personne qui ouvre ce lien devient ton amie, même sans compte.')),
    h('section', { class: 'form' }, h('h2', {}, f.friends.length ? plural(f.friends.length, 'ami') : 'Tes amis'),
      f.friends.length ? h('ul', { class: 'people' }, f.friends.map((x) => row(x, x.games ? `${plural(x.games, 'partie')} ensemble` : '',
        h('button', { class: 'ib sm', 'aria-label': `Retirer ${x.name}`, onclick: () => modal(`Retirer ${x.name} ?`, 'Vous ne serez plus amis. Vos parties continuent.', [{ label: 'Retirer', run: act(() => api('/friends/' + x.id, 'DELETE')) }, { label: 'Garder', primary: true }]) }, icon('close', 16)))))
        : h('p', { class: 'note' }, 'Personne pour l’instant. Ajoute un ami, et tu pourras l’inviter en créant une partie.')),
    ...(f.outgoing.length ? [h('section', { class: 'form' }, h('h2', {}, 'Demandes envoyées'), h('ul', { class: 'people' }, f.outgoing.map((x) => row(x, 'en attente', h('button', { class: 'btn small', onclick: act(() => api('/friends/' + x.id, 'DELETE')) }, 'Annuler')))))] : []),
    ...(f.known.length ? [h('section', { class: 'form' }, h('h2', {}, 'Vous avez joué ensemble'), h('ul', { class: 'people' }, f.known.map((x) => row(x, '', h('button', { class: 'btn small', onclick: act(() => api('/friends', 'POST', { id: x.id }), `Demande envoyée à ${x.name}`) }, 'Ajouter')))))] : []));
  const load = async () => { const f = await getFriends(); host.setRequests(f.incoming.length); if (root.isConnected) draw(f); };
  try { await load(); } catch (e) { root.replaceChildren(h('p', {}, (e as Error).message)); }
}

/** Liste d'amis à cocher. `taken` : ceux qui sont déjà dans la partie ou invités. */
export function picker(chosen: Set<string>, max: number, changed: () => void, empty: any, taken: string[] = []) {
  const box = h('div', { class: 'people pickers' }, h('p', { class: 'note' }, 'Chargement…'));
  getFriends().then((f) => {
    const list = f.friends.filter((x) => !taken.includes(x.name)); if (!list.length) return box.replaceChildren(empty);
    const boxes = list.map((x) => { const i = h('input', { type: 'checkbox', onchange: () => { i.checked ? chosen.add(x.id) : chosen.delete(x.id); lock(); changed(); } }) as HTMLInputElement; return { i, row: h('label', { class: 'check' }, i, h('span', {}, x.name)) }; });
    const lock = () => boxes.forEach(({ i }) => { i.disabled = !i.checked && chosen.size >= max; }); box.replaceChildren(...boxes.map((b) => b.row));
  }, (e) => box.replaceChildren(h('p', { class: 'note' }, (e as Error).message)));
  return box;
}
