import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import type { Track } from '../youtube/models';
import { playerState, setPlayerState, useLoading, useNowPlaying, usePlayerStore } from './store';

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

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function renderHook<T>(hook: () => T): { result: { current: T } } {
  const result = {} as { current: T };
  function Probe() {
    result.current = hook();
    return null;
  }
  act(() => void create(createElement(Probe)));
  return { result };
}

describe('useLoading', () => {
  const track: Track = { kind: 'track', id: 'a', title: 'A', artists: [], artwork: [] };
  beforeEach(() => usePlayerStore.setState({ queue: [track], index: 0 }));
  afterEach(() => usePlayerStore.setState({ queue: [], index: 0 }));

  it('is true at once when starting with a current track', () => {
    setPlayerState({ starting: true });
    const { result } = renderHook(() => useLoading());
    expect(result.current).toBe(true);
  });

  it('is false when starting with an empty queue', () => {
    usePlayerStore.setState({ queue: [] });
    setPlayerState({ starting: true });
    const { result } = renderHook(() => useLoading());
    expect(result.current).toBe(false);
  });

  it('waits for the delay when only buffering', () => {
    jest.useFakeTimers();
    try {
      setPlayerState({ status: 'buffering' });
      const { result } = renderHook(() => useLoading());
      expect(result.current).toBe(false);
      act(() => void jest.advanceTimersByTime(300));
      expect(result.current).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('stops once playback starts', () => {
    setPlayerState({ starting: true });
    const { result } = renderHook(() => useLoading());
    act(() => setPlayerState({ status: 'playing' }));
    expect(result.current).toBe(false);
  });
});

describe('useNowPlaying', () => {
  it('isPlaying ignores starting', () => {
    setPlayerState({ starting: true });
    const { result } = renderHook(() => useNowPlaying());
    expect(result.current.isPlaying).toBe(false);
  });
});
