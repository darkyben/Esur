import './replay.css';
import { FACTIONS } from '../engine/engine';
import type { Film } from '../engine/film';
import type { Theme } from '../engine/protocol';
import { Poster, finished, headOf, mapOfFilm, sceneOf } from './affiche';
import { folkArt } from './art';
import { tell } from './game';
import { crest, paint } from './crest';
import { MapView } from './mapview';
import { Story, Timeline, type Preset } from './timeline';
import { h, icon, modal, plural, store, toast } from './ui';

const SPEEDS = [0.25, 0.5, 1, 2, 4];
const clock = (ms: number) => { const s = Math.floor(ms / 1000 + 0.05); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const fr = (n: number) => String(n).replace('.', ',');

/** Le lecteur d'une partie finie, posé par-dessus l'écran qui l'a ouvert. */
export class ReplayScreen {
  private story: Story; private line: Timeline; private view: MapView; private t = 0; private playing = false; private speed = store.get('film:vitesse', 1); 
  /** Suivre l'action de près : un choix gardé à part pour les écrans où la carte entière se lit déjà, qui restent en vue globale par défaut. */
  private get followKey() { return this.view.readable ? 'film:suivre:global' : 'film:suivre'; }
  private get follow() { return store.get(this.followKey, false); }
  private raf = 0; private from = { at: 0, t: 0 }; private shownN = -1; private aimed = -1; private held = '';
  private root: HTMLElement; private turn = h('strong', {}); private sub = h('span', {}); private cap = h('div', { class: 'caption', role: 'status' }); private rows: { el: HTMLElement; armies: HTMLElement; bar: HTMLElement; crown: HTMLElement; nums: HTMLElement[] }[];
  private track = h('input', { type: 'range', min: 0, step: 1, 'aria-label': 'Moment de la partie' }) as HTMLInputElement; private marks = h('div', { class: 'cine-marks', 'aria-hidden': 'true' }); private time = h('span', { class: 'cine-time' });
  private playBtn = h('button', { class: 'cine-play', onclick: () => this.toggle() }); private modes = h('div', { class: 'seg', role: 'group', 'aria-label': 'Rythme' }); private followBtn: HTMLElement; private note = h('p', { class: 'note' });

  constructor(private film: Film, turn?: number) {
    this.story = new Story(film); this.line = new Timeline(this.story, store.get<Preset>('film:rythme', 'resume'));
    paint(film.seats); const stage = h('div', { class: 'cine-stage' }), b = (ic: string, label: string, run: () => void, cls = '') => h('button', { class: 'ib ' + cls, 'aria-label': label, title: label, onclick: run }, icon(ic));
    this.rows = film.seats.map((s, p) => {
      const armies = h('b', {}), bar = h('i', {}), crown = h('span', { class: 'lead', role: 'img', 'aria-label': 'le plus d’armées', title: 'Le plus d’armées' }, icon('hill', 17)), nums = [0, 1, 2].map(() => h('b', {}));
      const el = h('li', { class: 'p' + p }, s.faction !== 'aucun' && folkArt(s.faction, 38), h('div', { class: 'grow' },
        h('div', { class: 'cine-who' }, crest(s, 24), h('strong', {}, s.name), p === film.me && h('small', {}, 'toi'), s.faction !== 'aucun' && h('small', { class: 'cine-folk' }, FACTIONS[s.faction].name), crown, armies),
        h('div', { class: 'cine-bar' }, bar), h('div', { class: 'cine-nums' }, ['Attaques', 'Pertes', 'Renforts'].map((l, i) => h('span', {}, l, ' ', nums[i])))));
      return { el, armies, bar, crown, nums };
    });
    const speed = h('select', { 'aria-label': 'Vitesse', onchange: () => { this.speed = +speed.value; store.set('film:vitesse', this.speed); this.anchor(); } }, SPEEDS.map((x) => h('option', { value: x }, '×' + fr(x)))) as HTMLSelectElement; speed.value = String(this.speed);
    this.followBtn = h('button', { class: 'btn small', onclick: () => { store.set(this.followKey, !this.follow); this.aimed = -1; if (!this.follow) this.view.fit(); this.drawModes(); this.draw(); } }, icon('eclaireur', 18), 'Suivre');
    this.root = h('main', { class: 'cine', 'aria-label': 'Replay de la partie' },
      h('header', { class: 'cine-head' }, b('close', 'Fermer le replay', () => this.close()), h('div', { class: 'grow' }, this.turn, this.sub), document.fullscreenEnabled && b('wide', 'Plein écran', () => { if (document.fullscreenElement) void document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => toast('Plein écran impossible ici')); }), h('button', { class: 'btn primary small', onclick: () => this.export() }, icon('video', 18), 'Vidéo')),
      h('div', { class: 'cine-map' }, stage, this.cap),
      h('section', { class: 'cine-table', 'aria-label': 'Armées en jeu' }, h('h2', {}, 'Armées en jeu'), h('ol', {}, this.rows.map((r) => r.el)), film.from > 1 && h('p', { class: 'note' }, `Le replay est arrivé pendant cette partie : il commence au tour ${film.from}.`), this.note),
      h('footer', { class: 'cine-foot' },
        h('div', { class: 'cine-track' }, h('div', { class: 'cine-rail' }, this.marks, this.track), this.time),
        h('div', { class: 'cine-keys' }, b('again', 'Revenir au début', () => this.seek(0), 'cine-first'), b('skip', 'Tour précédent (Maj + flèche gauche)', () => this.jumpTurn(-1), 'flip'), b('prev', 'Action précédente (flèche gauche)', () => this.step(-1)), this.playBtn, b('step', 'Action suivante (flèche droite)', () => this.step(1)), b('skip', 'Tour suivant (Maj + flèche droite)', () => this.jumpTurn(1))),
        h('div', { class: 'cine-opts' }, this.modes, speed, this.followBtn)));
    document.body.append(this.root);
    this.view = new MapView(stage, mapOfFilm(film), document.documentElement.dataset.theme as Theme); this.view.quiet = true; this.view.showHills = film.settings.mode === 'collines'; this.view.pad = { top: 8, bottom: 50, left: 6, right: 6 }; this.view.fit(false);
    this.view.onTap = (x) => { if (x !== null) this.say(this.about(x), this.story.state(this.line.at(this.t)).owner[x]); };
    if (location.hash === '#test') (window as any).cine = this;
    this.track.addEventListener('input', () => { this.pause(); this.seek(+this.track.value); });
    document.addEventListener('keydown', this.key); document.addEventListener('visibilitychange', this.hide);
    this.setup(); if (turn === undefined) this.draw(); else this.seek(this.line.turns[turn - film.from] ?? 0); this.playBtn.focus({ preventScroll: true });
  }
  private close() { cancelAnimationFrame(this.raf); this.view.destroy(); document.removeEventListener('keydown', this.key); document.removeEventListener('visibilitychange', this.hide); this.root.remove(); if (document.fullscreenElement) void document.exitFullscreen(); }
  /** Onglet caché : on s'arrête, pour ne pas sauter au retour. */
  private hide = () => { if (document.hidden) this.pause(); };
  private key = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement; if (document.querySelector('.veil') || el.matches?.('input[type=text],select')) return;
    if (e.key === ' ') { if (el.closest?.('button')) return; e.preventDefault(); this.toggle(); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); const d = e.key === 'ArrowRight' ? 1 : -1; if (e.shiftKey) this.jumpTurn(d); else this.step(d); }
    else if (e.key === 'Escape' && !document.fullscreenElement) this.close();
  };

  // ---------- Lecture ----------
  private anchor() { this.from = { at: performance.now(), t: this.t }; }
  private toggle() { if (this.playing) return this.pause(); if (this.t >= this.line.duration) this.t = 0; this.playing = true; this.held = ''; this.anchor(); this.drawPlay(); this.raf = requestAnimationFrame(this.tick); }
  private pause() { if (!this.playing) return; this.playing = false; cancelAnimationFrame(this.raf); this.drawPlay(); }
  private tick = (now: number) => {
    if (!this.playing) return; this.t = Math.min(this.line.duration, this.from.t + Math.max(0, now - this.from.at) * this.speed); this.draw();
    if (this.t >= this.line.duration) return this.pause(); this.raf = requestAnimationFrame(this.tick);
  };
  private seek(t: number) { this.t = Math.max(0, Math.min(this.line.duration, t)); this.held = ''; this.anchor(); this.draw(); this.drawPlay(); }
  /** Une action à la fois, donc toujours dans le rythme détaillé. En avant : son résultat. En arrière : juste avant la dernière résolue. */
  private step(d: 1 | -1) {
    this.pause(); if (this.line.preset !== 'detail') this.setPreset('detail');
    const L = this.line; let i = L.at(this.t) - (d < 0 ? 1 : 0); while (L.shots[i] && !L.shows(i)) i += d;
    this.seek(!L.shots[i] ? (d > 0 ? L.duration : 0) : d > 0 ? L.rest(i) : L.shots[i].start - 1);
  }
  private jumpTurn(d: 1 | -1) { const T = this.line.turns, k = this.line.turnAt(this.t); this.seek(d > 0 ? T[k + 1] ?? this.line.duration : this.t > T[k] + 500 ? T[k] : T[k - 1] ?? 0); }
  /** Change de rythme sans changer de moment : même action, même avancement. */
  private setPreset(p: Preset) {
    const a = this.line, n = a.at(this.t), b = new Timeline(this.story, p), prev = (l: Timeline) => l.shots[n - 1]?.hit ?? 0, end = (l: Timeline) => l.shots[n]?.hit ?? l.duration;
    const part = (this.t - prev(a)) / Math.max(1, end(a) - prev(a)); this.line = b; store.set('film:rythme', p); this.aimed = -1; this.setup(); this.seek(prev(b) + Math.min(0.99, part) * (end(b) - prev(b)));
  }

  // ---------- Affichage ----------
  private setup() {
    const L = this.line; this.track.max = String(L.duration); const every = Math.ceil(L.turns.length / 12);
    this.marks.replaceChildren(...L.turns.map((t, k) => h('i', { class: k % every ? '' : 'num', style: { left: (t / L.duration) * 100 + '%' } }, k % every ? '' : this.film.from + k)));
    this.note.textContent = L.preset === 'resume' && L.shots.length > 60 ? 'Dans le résumé, les combats se chevauchent. « Détail » les montre un par un, au même endroit de la partie.' : '';
    this.shownN = -1; this.drawModes(); this.drawPlay();
  }
  private drawModes() {
    const len = Math.round(new Timeline(this.story, 'resume').duration / 1000);
    this.modes.replaceChildren(...([['resume', `Résumé ${len} s`], ['detail', 'Détail']] as [Preset, string][]).map(([p, l]) => h('button', { class: this.line.preset === p ? 'on' : '', 'aria-pressed': String(this.line.preset === p), onclick: () => { if (this.line.preset !== p) this.setPreset(p); } }, l)));
    this.followBtn.hidden = this.line.preset !== 'detail'; this.followBtn.classList.toggle('primary', this.follow); this.followBtn.setAttribute('aria-pressed', String(this.follow)); this.followBtn.title = 'La carte se rapproche de chaque action';
  }
  private drawPlay() { const end = this.t >= this.line.duration, l = this.playing ? 'Pause' : end ? 'Rejouer' : 'Lecture'; this.playBtn.replaceChildren(icon(this.playing ? 'pause' : end ? 'again' : 'play', 26)); this.playBtn.setAttribute('aria-label', l); this.playBtn.title = l + ' (espace)'; }
  private who = (p: number) => (p < 0 ? 'Neutre' : this.film.seats[p].name);
  private tn = (t: number) => { const d = mapOfFilm(this.film).territories[t]; return document.documentElement.dataset.theme === 'spatial' ? d.sci : d.name; };
  private about(t: number) { const s = this.story.state(this.line.at(this.t)); return `${this.tn(t)} : ${this.who(s.owner[t])}, ${plural(s.armies[t], 'armée')}`; }
  /** Une précision demandée par le joueur reste affichée jusqu'à la suite de la lecture. */
  private say(text: string, p: number) { this.held = text; this.caption(text, p); }
  private caption(text: string, p: number) { const cls = text ? 'caption on ' + (p >= 0 ? 'p' + p : 'neutral') : 'caption'; if (this.cap.className !== cls) this.cap.className = cls; if (text && this.cap.textContent !== text) this.cap.textContent = text; }

  private draw() {
    const L = this.line, S = this.story, t = this.t, n = L.at(t), bars = L.bars(t), max = Math.max(1, ...bars);
    this.view.effects = L.effects(t); this.view.render(sceneOf(L, t, this.film.me));
    this.rows.forEach((r, p) => { r.bar.style.transform = `scaleX(${bars[p] / max})`; });
    if (n !== this.shownN) {
      this.shownN = n; const lead = S.leader(n), { owner } = S.state(n);
      S.stats(n).forEach((q, p) => { const r = this.rows[p]; r.armies.textContent = String(q.armies); [q.attacks, q.lost, q.gained].forEach((v, i) => { r.nums[i].textContent = String(v); }); r.crown.hidden = p !== lead; r.el.classList.toggle('out', !q.armies && !owner.includes(p)); });
    }
    const head = headOf(L, t); if (this.turn.textContent !== head.turn) this.turn.textContent = head.turn; if (this.sub.textContent !== head.map) this.sub.textContent = head.map;
    this.track.value = String(Math.round(t)); this.track.setAttribute('aria-valuetext', `${head.turn}, ${clock(t)}`); this.time.textContent = `${clock(t)} / ${clock(L.duration)}`;
    if (this.held) return;
    const i = L.current(t), e = S.events[i];
    if (finished(L, t)) this.caption(`${this.who(this.film.winner)} l’emporte`, this.film.winner);
    else if (L.preset === 'detail' && e) this.caption(tell(e, { me: this.film.me, who: this.who, tn: this.tn }), 'p' in e ? e.p : -1);
    else this.caption('', -1);
    if (L.preset === 'detail' && e && i !== this.aimed && this.follow) {
      this.aimed = i; const at = e.k === 'move' ? [e.from!, e.to] : e.k === 'annule' ? [e.from, e.to] : e.k === 'deploy' ? [e.t] : e.k === 'coffre' ? [e.hill] : e.k === 'tresor' ? e.ts : (e.k === 'card' || e.k === 'renait' || e.k === 'effet' || e.k === 'leurre' || e.k === 'embuscade' || e.k === 'boum') && e.t !== undefined ? [e.t] : [];
      if (at.length) this.view.frameOn(at, 380 / Math.max(1, this.speed));
    }
  }

  // ---------- Vidéo ----------
  private export() {
    this.pause(); const line = new Timeline(this.story, 'resume'), box = h('div', { class: 'stack cine-export' }), coarse = matchMedia('(pointer: coarse)').matches; let hd = !coarse, url = '';
    modal('Vidéo de la partie', box, []); box.closest('.modal')!.classList.add('cine-modal');
    const secs = Math.round(line.duration / 1000), sleep = (p: Poster) => p.destroy();
    const gone = () => { if (!box.isConnected) { URL.revokeObjectURL(url); return true; } return false; };
    const failed = (text: string) => box.replaceChildren(h('p', {}, text), h('button', { class: 'btn', onclick: start }, 'Réessayer'));
    const start = async () => {
      URL.revokeObjectURL(url); url = ''; box.replaceChildren(h('p', { class: 'note' }, 'Préparation…'));
      let kit: typeof import('./video'); try { kit = await import('./video'); } catch { return failed('L’export ne s’est pas chargé. Vérifie ta connexion, puis réessaie.'); }
      const look = await Poster.make(line, 540); if (gone()) return sleep(look); look.draw(Math.min(line.duration, line.preset === this.line.preset ? this.t : (this.t / this.line.duration) * line.duration));
      const pick = async () => {
        const size = { height: hd ? 1080 : 720, fps: hd ? 60 : 30 }, format = await kit.formatFor(size, line.duration); if (gone()) return sleep(look);
        const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Qualité' }, ([[true, '1080p, 60 images/s'], [false, '720p, plus rapide']] as [boolean, string][]).map(([v, l]) => h('button', { class: v === hd ? 'on' : '', 'aria-pressed': String(v === hd), onclick: () => { hd = v; void pick(); } }, l)));
        box.replaceChildren(look.canvas, seg, h('p', {}, !format ? 'Ce navigateur ne sait pas créer de vidéo à cette taille. Essaie l’autre qualité, ou ouvre le replay dans une version récente de Chrome, Edge ou Safari.' : `Toute la partie en ${secs} secondes, sans brouillard. Fichier ${format.ext === 'mp4' ? 'MP4' : 'WebM (ce navigateur ne sait pas faire de MP4)'} de moins de 10 Mo, la limite de Discord sans abonnement.`),
          h('button', { class: 'btn primary big', disabled: !format, onclick: () => { sleep(look); void run(kit, size, format!); } }, icon('video', 20), 'Créer la vidéo'));
      };
      await pick();
    };
    const run = async (kit: typeof import('./video'), size: import('./video').Size, format: import('./video').Format) => {
      const ctl = new AbortController(), bar = h('progress', { max: 1, value: 0 }), text = h('p', { role: 'status' }, 'Création de la vidéo…'); let poster: Poster | null = null;
      const lock = await (navigator as any).wakeLock?.request('screen').catch(() => null);
      try {
        poster = await Poster.make(line, size.height);
        box.replaceChildren(poster.canvas, bar, text, h('button', { class: 'btn', onclick: () => ctl.abort() }, 'Annuler'));
        const blob = await kit.record(poster, line.duration, size.fps, format, ctl.signal, (u, retry) => { if (!box.isConnected) return ctl.abort(); bar.value = u; text.textContent = `${retry ? 'Trop lourd pour Discord, deuxième passage' : 'Création de la vidéo'} : ${Math.round(u * 100)} %. Garde cette page ouverte.`; });
        if (gone()) return; url = URL.createObjectURL(blob);
        const name = `lastombe-${this.film.settings.mapId}-${this.film.from + this.film.turns.length - 1}-tours.${format.ext}`, file = new File([blob], name, { type: format.mime }), video = h('video', { src: url, controls: true, playsinline: true, loop: true });
        const share = navigator.canShare?.({ files: [file] }) && h('button', { class: 'btn' + (coarse ? ' primary big' : ''), onclick: () => navigator.share({ files: [file] }).catch((e) => { if (e.name !== 'AbortError') toast('Partage impossible, télécharge la vidéo'); }) }, icon('share', 18), 'Partager');
        const down = h('a', { class: 'btn' + (share && coarse ? '' : ' primary big'), href: url, download: name }, 'Télécharger');
        box.replaceChildren(video, h('p', {}, `${size.height}p, ${size.fps} images/s, ${secs} s, ${(blob.size / 1e6).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo. ${blob.size > kit.LIMIT ? 'Elle dépasse la limite de Discord : choisis 720p.' : 'Glisse-la dans Discord.'}`), ...(share ? (coarse ? [share, down] : [down, share]) : [down]), h('button', { class: 'btn link', onclick: start }, 'Refaire dans une autre qualité'));
        const watch = new MutationObserver(() => { if (gone()) watch.disconnect(); }); watch.observe(document.body, { childList: true });
      } catch (e) { if (!box.isConnected) return; if (ctl.signal.aborted) return void start(); console.error(e); failed(`La vidéo n’a pas pu être créée (${(e as Error).message}). ${size.height > 720 ? 'Essaie en 720p.' : 'Ferme les autres onglets et réessaie.'}`); }
      finally { poster?.destroy(); lock?.release?.().catch(() => {}); }
    };
    void start();
  }
}
