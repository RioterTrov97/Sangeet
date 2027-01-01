import type { PlayerStoreState } from '../player/store';
import { createMiniPlayer, showsMiniPlayer } from './miniPlayer';

const state = (songs: number, status: PlayerStoreState['status'] = 'idle', index = 0) =>
  ({ queue: Array.from({ length: songs }, (_, i) => ({ id: `${i}` })), index, status }) as unknown as PlayerStoreState;
const flush = () => new Promise((r) => setImmediate(r));

describe('mini player', () => {
  it('is hidden only with no song loaded and nothing playing', () => {
    expect(showsMiniPlayer(state(0))).toBe(false);
    expect(showsMiniPlayer(state(1))).toBe(true);
    expect(showsMiniPlayer(state(1, 'paused'))).toBe(true);
    expect(showsMiniPlayer(state(0, 'playing'))).toBe(true);
    expect(showsMiniPlayer(state(0, 'buffering'))).toBe(true);
  });
  it('tells CarPlay once per change, and again after a reconnect', async () => {
    const set = jest.fn(async (_on: boolean) => true);
    const m = createMiniPlayer(set, () => {});
    for (const s of [state(0), state(0), state(2, 'buffering'), state(2, 'playing'), state(2, 'paused'), state(0)]) m.update(s);
    await flush();
    expect(set.mock.calls.map(([on]) => on)).toEqual([false, true, false]);
    m.forget();
    m.update(state(0));
    await flush();
    expect(set).toHaveBeenCalledTimes(4);
  });
  it('tries again after a failure, and never throws into the player', async () => {
    const warn = jest.fn();
    const set = jest.fn(() => {
      throw new Error('old build');
    });
    const m = createMiniPlayer(set, warn);
    m.update(state(1));
    await flush();
    m.update(state(1));
    await flush();
    expect([set.mock.calls.length, warn.mock.calls.length]).toEqual([2, 2]);
  });
});
