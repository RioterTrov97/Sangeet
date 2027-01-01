import { playTracks } from '../player';
import { setPlayerState, usePlayerStore } from '../player/store';
import type { Track } from '../youtube/models';
import { dropFailedOpening, openPlaying, useOpening } from './opening';
import { playSong } from './playSong';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('../util/log', () => ({ log: jest.fn(), logWarn: jest.fn() }));
jest.mock('../player', () => ({ playTracks: jest.fn() }));

const song = (id: string): Track => ({ kind: 'track', id, title: id.toUpperCase(), artists: [], artwork: [] });
const play = playTracks as jest.Mock;
const shown = () => useOpening.getState().item;
const settle = async () => {
  for (let i = 0; i < 6; i++) await Promise.resolve();
};

let clock = 1_000_000;
beforeEach(() => {
  jest.useFakeTimers({ now: (clock += 60_000), doNotFake: ['queueMicrotask', 'nextTick'] });
  mockPush.mockClear();
  play.mockReset();
  play.mockImplementation(async (tracks: Track[], index: number, opts?: { source?: string }) => setPlayerState({ queue: [...tracks], index, source: opts?.source, status: 'buffering' }));
  usePlayerStore.setState({ queue: [song('old')], index: 0, source: 'before', status: 'playing', starting: false });
  useOpening.setState({ item: undefined });
});
afterEach(() => {
  jest.runAllTimers();
  jest.useRealTimers();
});

it('opens the player on the song at once and lets go when the queue has it', async () => {
  let ready!: () => void;
  play.mockImplementation(() => new Promise<void>((r) => (ready = () => (setPlayerState({ queue: [song('a')], index: 0, status: 'buffering' }), r()))));
  playSong([song('a')], 0);
  expect(mockPush).toHaveBeenCalledWith('/player');
  expect(shown()?.track?.id).toBe('a');
  ready();
  expect(shown()).toBeUndefined();
  expect(usePlayerStore.getState().starting).toBe(true);
});

it('opens one player for several quick taps and plays the last song', () => {
  playSong([song('a')], 0);
  playSong([song('b')], 0);
  playSong([song('c')], 0);
  expect(mockPush).toHaveBeenCalledTimes(1);
  expect(usePlayerStore.getState().queue[0].id).toBe('c');
});

it('shows a playlist while it loads, then plays it', async () => {
  let loaded!: (t: Track[]) => void;
  openPlaying({ title: 'Mix', art: [] }, () => new Promise((r) => (loaded = (tracks) => r({ tracks, opts: { source: 'playlist:x' } }))));
  expect(mockPush).toHaveBeenCalledTimes(1);
  setPlayerState({ queue: [song('old'), song('related')] }); // the old queue is topped up meanwhile
  expect(shown()?.title).toBe('Mix');
  loaded([song('m')]);
  await settle();
  expect(shown()).toBeUndefined();
  expect(usePlayerStore.getState().queue[0].id).toBe('m');
});

it('does not replace a song picked while the playlist was loading', async () => {
  let loaded!: (t: Track[]) => void;
  openPlaying({ title: 'Mix', art: [] }, () => new Promise((r) => (loaded = (tracks) => r({ tracks }))));
  playSong([song('b')], 0, { source: 'home' });
  loaded([song('m')]);
  await settle();
  expect(usePlayerStore.getState().queue[0].id).toBe('b');
  expect(play).toHaveBeenCalledTimes(1);
});

it('gives way to a Play button pressed while it was loading', async () => {
  let loaded!: (t: Track[]) => void;
  openPlaying({ title: 'Mix', art: [] }, () => new Promise((r) => (loaded = (tracks) => r({ tracks }))));
  setPlayerState({ queue: [song('z')], index: 0, source: 'album:z', status: 'buffering' });
  expect(shown()).toBeUndefined();
  loaded([song('m')]);
  await settle();
  expect(play).not.toHaveBeenCalled();
});

it('offers a retry when it cannot be loaded, and forgets it when the player closes', async () => {
  const load = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ tracks: [] });
  openPlaying({ title: 'Mix', art: [] }, load);
  await settle();
  expect(shown()?.failed).toBe(true);
  shown()!.retry();
  expect(shown()?.failed).toBeUndefined();
  await settle();
  expect(load).toHaveBeenCalledTimes(2);
  expect(shown()?.failed).toBe(true); // an empty playlist is a failure too
  dropFailedOpening();
  expect(shown()).toBeUndefined();
});
