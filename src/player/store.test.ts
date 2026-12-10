import { playerState, setPlayerState, usePlayerStore } from './store';

beforeEach(() => usePlayerStore.setState({ starting: false, status: 'paused' }));

describe('starting', () => {
  it('is set on play', () => {
    setPlayerState({ starting: true });
    expect(playerState().starting).toBe(true);
  });

  it('stays set while buffering', () => {
    setPlayerState({ starting: true });
    setPlayerState({ status: 'buffering' });
    expect(playerState().starting).toBe(true);
  });

  it.each(['playing', 'paused', 'idle'] as const)('clears when status becomes %s', (status) => {
    setPlayerState({ starting: true });
    setPlayerState({ status });
    expect(playerState().starting).toBe(false);
  });
});
