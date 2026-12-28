import { describe, expect, it } from 'vitest';
import { GENES, botOrders } from '../src/ai/bot';
import { GAME_MODES, PLAYABLE, createGame, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState } from '../src/engine/engine';
import { filmOf, packTurn, startOf, unpack, type Film, type Packed } from '../src/engine/film';
import { Story, Timeline } from '../src/client/timeline';

/** Une partie entière entre IA, avec l'état réel au début de chaque tour. */
function play(seed: number, mode: GameState['settings']['mode'], factions: FactionId[], max = 30) {
  let s = createGame(4, seed, { mode, factions: true, creep: true, mapId: seed % 2 ? 'japon' : 'tremac' }, factions); const r = { rng: seed }, rand = () => nextRandom(r);
  const start = startOf(s), turns: Packed[][] = [], states = [s];
  while (s.winner === null && turns.length < max) {
    const res = resolveTurn(s, s.players.map((p, i) => (p.alive ? sanitize(s, i, botOrders(viewFor(s, i), GENES, rand)) : null)));
    turns.push(packTurn(s, res)); s = res.state; states.push(s);
  }
  const film: Film = JSON.parse(JSON.stringify(filmOf({ ...s, winner: s.winner ?? 0 }, start, turns, 'TEST', 0, [0, 1, 2, 3].map((i) => ({ name: i < 2 ? 'Jumeau' : 'J' + i, bot: false })))));
  return { film, states };
}
const games = Array.from({ length: 6 }, (_, k) => play(k + 1, GAME_MODES[k % 3], [0, 1, 2, 3].map((i) => PLAYABLE[(k * 4 + i) % PLAYABLE.length])));

describe('replay', () => {
  it('redonne exactement l’état réel à la fin de chaque tour, avec tous les peuples', () => {
    for (const { film, states } of games) {
      const story = new Story(film); let n = 0;
      unpack(film).forEach((turn, k) => { n += turn.length; const st = story.state(n); expect(st.owner).toEqual(states[k + 1].owner); expect(st.armies).toEqual(states[k + 1].armies); });
      expect(n).toBe(story.events.length);
    }
  });
  it('compte juste : armées = départ + renforts − pertes', () => {
    for (const { film, states } of games.filter((g) => !g.film.seats.some((x) => x.faction === 'phenix'))) {
      const story = new Story(film), end = story.stats(story.events.length), last = states.at(-1)!;
      end.forEach((x, p) => { const sum = (s: GameState) => s.owner.reduce((a, o, t) => a + (o === p ? s.armies[t] : 0), 0); expect(x.armies).toBe(sum(last)); expect(x.armies).toBe(sum(states[0]) + x.gained - x.lost); });
    }
  });
  it('donne la même scène en lecture, en saut et à reculons', () => {
    for (const { film } of games.slice(0, 3)) for (const preset of ['resume', 'detail'] as const) {
      const story = new Story(film), line = new Timeline(story, preset), at = Array.from({ length: 60 }, (_, i) => (line.duration * i) / 59);
      const scene = (l: Timeline, t: number) => JSON.stringify([l.at(t), l.story.state(l.at(t)), l.story.stats(l.at(t)), l.effects(t), l.bars(t)]);
      const forward = at.map((t) => scene(line, t));
      expect([...at].reverse().map((t) => scene(line, t)).reverse()).toEqual(forward);
      const other = new Timeline(new Story(film), preset); for (const i of [40, 3, 59, 0, 21, 20]) expect(scene(other, at[i])).toBe(forward[i]);
    }
  });
  it('garde l’ordre réel et tient dans la durée annoncée', () => {
    for (const { film } of games) {
      const story = new Story(film), r = new Timeline(story, 'resume'), d = new Timeline(story, 'detail');
      expect(r.duration).toBeLessThanOrEqual(45000); expect(r.at(r.duration)).toBe(story.events.length); expect(d.at(d.duration)).toBe(story.events.length); expect(r.at(0)).toBe(0);
      for (const l of [r, d]) for (let i = 1; i < l.shots.length; i++) { expect(l.shots[i].hit).toBeGreaterThanOrEqual(l.shots[i - 1].hit); expect(l.shots[i].start).toBeLessThanOrEqual(l.shots[i].hit); }
    }
  });
});
