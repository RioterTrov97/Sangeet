import { setDb } from '../db/client';
import * as plays from '../db/plays';
import { memoryDb } from '../db/testDb';
import { createLocalPlaylist, initLibrary, isLiked, toggleLike, removeFromLocalPlaylist } from '../library/store';
import type { Track } from '../youtube/models';
import { useNet } from '../downloads/net';
import { clearListening, hasMixes, listMixes, mixesChanged, mixTracks, setMixOffline, skippedPlaces, syncOfflineMixesDaily, timedMix } from '.';

jest.mock('../util/storage', () => ({ getJson: () => undefined, setJson: () => {} }));
const mockSync = jest.fn();
jest.mock('../downloads/manager', () => ({ syncGroupDownload: (...a: unknown[]) => mockSync(...a) }));

const DAY = 86_400_000;
const t = (id: string): Track => ({ kind: 'track', id, title: id, artists: [{ id: 'A', name: 'A' }], artwork: [], durationSec: 200 });
const db = memoryDb();
const play = (id: string, daysAgo: number, n: number, skips = 0) => plays.addPlay(db, t(id), { plays: n, skips, seconds: 200 * n }, Date.now() - daysAgo * DAY);

beforeAll(() => {
  setDb(db);
  initLibrary();
});
afterAll(() => setDb(undefined));

it('shows nothing until there is enough listening, then only the lists that have songs', () => {
  expect(listMixes()).toEqual([]);
  expect(hasMixes()).toBe(false);
  for (let i = 0; i < 6; i++) {
    play(`now${i}`, 1, 6 - i);
    play(`old${i}`, 100, 9);
  }
  expect(listMixes()).toEqual([]); // not built again on its own
  mixesChanged();
  expect(hasMixes()).toBe(true);
  const ids = listMixes().map((m) => m.id);
  expect(ids).toEqual(expect.arrayContaining(['timed', 'most-played', 'forgotten', 'new-to-you']));
  expect(ids).not.toContain('liked-not-lately');
  expect(ids).not.toContain('skipped');
  expect(mixTracks('most-played')[0].id).toBe('now0');
  expect(mixTracks('forgotten').every((x) => x.id.startsWith('old'))).toBe(true);
  expect(mixTracks('nope')).toEqual([]);
  expect(timedMix(15).reduce((n, x) => n + x.durationSec!, 0)).toBeGreaterThan(700);
});

it('songs that keep being skipped are listed only where they can be removed', () => {
  play('meh', 2, 1, 9);
  mixesChanged();
  expect(skippedPlaces()).toEqual([]);
  const id = createLocalPlaylist('Road trip', [t('meh')]);
  toggleLike(t('meh'));
  expect(skippedPlaces()).toMatchObject([{ skips: 9, starts: 10, liked: true, playlists: [{ id, name: 'Road trip' }] }]);
  expect(listMixes().find((m) => m.id === 'skipped')?.count).toBe(1);
  removeFromLocalPlaylist(id, 'meh');
  expect(isLiked('meh')).toBe(true);
  expect(skippedPlaces()[0].playlists).toEqual([]);
});

it('a kept mix waits for Wi-Fi, follows once a day, and is left alone after the data is cleared', () => {
  useNet.setState({ wifi: false });
  setMixOffline('forgotten', true);
  syncOfflineMixesDaily();
  expect(mockSync).not.toHaveBeenCalled();
  useNet.setState({ wifi: true });
  syncOfflineMixesDaily();
  syncOfflineMixesDaily();
  expect(mockSync).toHaveBeenCalledTimes(1);
  expect(mockSync.mock.calls[0][0]).toEqual({ kind: 'mix', id: 'forgotten', name: 'Forgotten favourites' });
  clearListening();
  setMixOffline('forgotten', true);
  expect(mockSync).toHaveBeenCalledTimes(1);
  expect(mixTracks('most-played')).toEqual([]);
});
