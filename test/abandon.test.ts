import { describe, expect, it } from 'vitest';
import { GENES, botOrders } from '../src/ai/bot';
import { surrender } from '../src/engine/abandon';
import { GAME_MODES, NEUTRAL, PLAYABLE, createGame, nextRandom, resolveTurn, sanitize, viewFor, type FactionId, type GameState } from '../src/engine/engine';
import { filmOf, packTurn, startOf, unpack, type Packed } from '../src/engine/film';
import { Story, Timeline } from '../src/client/timeline';

const play = (s: GameState, rand: () => number) => resolveTurn(s, s.players.map((p, i) => (p.alive ? sanitize(s, i, botOrders(viewFor(s, i), GENES, rand)) : null)));

describe('abandon', () => {
  it('à deux, la partie s’arrête et l’autre gagne, sur la carte telle qu’elle est', () => {
    const s = createGame(2, 5), { state, patch } = surrender(s, 0);
    expect([state.winner, state.winBy, patch.length]).toEqual([1, 'abandon', 0]); expect(state.owner).toEqual(s.owner);
  });
  it('à trois dont un éliminé, c’est encore un duel', () => {
    const s = createGame(3, 5); s.players[1].alive = false; s.owner = s.owner.map((o) => (o === 1 ? NEUTRAL : o));
    expect(surrender(s, 2).state.winner).toBe(0);
  });
  it('à plus, les régions redeviennent neutres : armées intactes, 0 remplacé par 2', () => {
    const s = createGame(4, 7), mine = s.owner.flatMap((o, t) => (o === 2 ? [t] : [])); s.armies[mine[0]] = 0; s.armies[mine[1]] = 13;
    const copy = structuredClone(s), { state } = surrender(s, 2);
    expect(s).toEqual(copy); expect(state.winner).toBeNull(); expect(state.players[2].alive).toBe(false);
    expect(mine.map((t) => state.owner[t])).toEqual(mine.map(() => NEUTRAL)); expect([state.armies[mine[0]], state.armies[mine[1]]]).toEqual([2, 13]);
    s.owner.forEach((o, t) => { if (o !== 2) expect([state.owner[t], state.armies[t]]).toEqual([o, s.armies[t]]); });
  });
  it('le spectateur voit toute la carte, les autres gardent leur brouillard', () => {
    const { state } = surrender(createGame(4, 7), 2);
    expect(viewFor(state, 2).owner).toEqual(state.owner); expect(viewFor(state, 2).armies).toEqual(state.armies); expect(viewFor(state, 0).armies).toContain(null);
  });
  it('avec tous les peuples et tous les modes : la partie continue, sans trace du parti, et le replay reste exact', () => {
    PLAYABLE.forEach((f, k) => {
      const folk: FactionId[] = [f, 'bastion', 'changelins', PLAYABLE[(k + 9) % PLAYABLE.length]], r = { rng: k + 1 }, rand = () => nextRandom(r);
      let s = createGame(4, k + 1, { mode: GAME_MODES[k % 3], factions: true, creep: true, mapId: k % 2 ? 'japon' : 'tremac' }, folk); const start = startOf(s), turns: Packed[][] = [], states = [s];
      for (let n = 1; n <= 9 && s.winner === null; n++) {
        const gone: Packed[] = [];
        if (n === 5 && s.players[0].alive && s.players.filter((p) => p.alive).length > 2) { const x = surrender(s, 0); s = x.state; gone.push({ k: 'abandon', p: 0, patch: x.patch }); }
        const res = play(s, rand); turns.push([...gone, ...packTurn(s, res)]); s = res.state; states.push(s);
        if (gone.length) { expect(s.owner).not.toContain(0); expect(res.all.some((e) => 'p' in e && e.p === 0)).toBe(false); }
      }
      const film = filmOf({ ...s, winner: s.winner ?? 1 }, start, turns, 'TEST', 0, [0, 1, 2, 3].map((i) => ({ name: 'J' + i, bot: false }))), story = new Story(film); let n = 0;
      unpack(film).forEach((turn, i) => { n += turn.length; const st = story.state(n); expect(st.owner).toEqual(states[i + 1].owner); expect(st.armies).toEqual(states[i + 1].armies); });
      const line = new Timeline(story, 'detail'); for (let t = 0; t < line.duration; t += line.duration / 20) line.effects(t);
    });
  });
});
