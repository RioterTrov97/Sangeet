import type { Track } from '../youtube/models';

const mockCached: ((e: { id: string }) => void)[] = [];
const mockNotSaved: ((e: { id: string }) => void)[] = [];
const mockSetSaveable = jest.fn();
jest.mock('../../modules/stream-proxy', () => ({ __esModule: true, default: { addListener: (e: string, l: (e: { id: string }) => void) => void (e === 'onSongCached' ? mockCached : mockNotSaved).push(l), setSaveable: (l: string[]) => mockSetSaveable(l) } }));
jest.mock('../util/storage', () => ({ getJson: () => undefined, setJson: () => {} }));
const mockSaved = new Set<string>();
jest.mock('../downloads/autoCache', () => ({ isAvailableOffline: (id: string) => mockSaved.has(id) }));
const mockPrefetch = jest.fn((_: string) => Promise.resolve(true));
jest.mock('./proxy', () => ({ prefetch: (id: string) => mockPrefetch(id) }));

/* eslint-disable @typescript-eslint/no-require-imports -- must load after the mocks above are initialised */
const { aheadCount, aheadProtected, saveAhead } = require('./saveAhead') as typeof import('./saveAhead');
const { useNet } = require('../downloads/net') as typeof import('../downloads/net');
const { setDownloadSettings } = require('../downloads/settings') as typeof import('../downloads/settings');
const { setPlayerState } = require('./store') as typeof import('./store');

const queue = (p: string, n = 15): Track[] => Array.from({ length: n }, (_, i) => ({ kind: 'track', id: `${p}${i}`, title: '', artists: [], artwork: [] }));
const flush = () => new Promise((r) => setImmediate(r));
const asked = () => mockPrefetch.mock.calls.map((c) => c[0]);
const save = async (id: string) => {
  mockSaved.add(id);
  mockCached.forEach((l) => l({ id }));
  await flush();
};

beforeAll(() => void jest.spyOn(console, 'log').mockImplementation(() => {}));
beforeEach(() => {
  mockPrefetch.mockClear();
  mockSetSaveable.mockClear();
});
afterAll(() => setPlayerState({ queue: [], index: -1 }));

it('counts: the setting on Wi-Fi, one song on mobile data unless allowed, two resolved when nothing is saved', () => {
  const s = { saves: true, autoAhead: 5, aheadOnMobile: false, wifi: true };
  expect(aheadCount(s)).toBe(5);
  expect(aheadCount({ ...s, wifi: false })).toBe(1);
  expect(aheadCount({ ...s, wifi: false, aheadOnMobile: true })).toBe(5);
  expect(aheadCount({ ...s, saves: false })).toBe(2);
});

it('does nothing for a restored queue until a song plays, then saves nearest first, two at a time', async () => {
  setPlayerState({ queue: queue('a'), index: 0 });
  await flush();
  expect(asked()).toEqual([]);
  saveAhead();
  await flush();
  expect(asked()).toEqual(['a1', 'a2']);
  expect(mockSetSaveable).toHaveBeenLastCalledWith(['a0', 'a1', 'a2', 'a3', 'a4', 'a5']);
  await save('a1');
  expect(asked()).toEqual(['a1', 'a2', 'a3']);
  for (const id of ['a2', 'a3', 'a4', 'a5']) await save(id);
  expect(asked()).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);
  expect([...aheadProtected()]).toEqual(['a0', 'a1', 'a2', 'a3', 'a4', 'a5']);
});

it('follows the queue and the setting', async () => {
  setPlayerState({ index: 1 });
  await flush();
  expect(asked()).toEqual(['a6']);
  await save('a6');
  setDownloadSettings({ autoAhead: 99 });
  expect(mockSetSaveable.mock.lastCall![0]).toHaveLength(11);
  await flush();
  expect(asked()).toEqual(['a6', 'a7', 'a8']);
  await save('a7');
  await save('a8');
  setDownloadSettings({ autoAhead: 5 });
  await save('a9');
  await save('a10');
});

it('mobile data: only the next song; offline: nothing; a failed song does not hold up the next', async () => {
  useNet.setState({ wifi: false });
  setPlayerState({ queue: queue('m'), index: 0 });
  await flush();
  expect(asked()).toEqual(['m1']);
  await save('m1');
  expect(asked()).toEqual(['m1']);
  useNet.setState({ wifi: true, connected: false });
  setPlayerState({ queue: queue('o'), index: 0 });
  await flush();
  expect(asked()).toEqual(['m1']);
  useNet.setState({ connected: true });
  mockPrefetch.mockImplementation((id) => Promise.resolve(id !== 'f1'));
  setPlayerState({ queue: queue('f'), index: 0 });
  await flush();
  expect(asked()).toEqual(['m1', 'f1', 'f2', 'f3']);
  await save('f2');
  await save('f3');
  await save('f4');
  await save('f5');
});

it('a save the proxy gives up on, or a song that left the queue, makes room at once', async () => {
  mockPrefetch.mockImplementation(() => Promise.resolve(true));
  setPlayerState({ queue: queue('x'), index: 0 });
  await flush();
  expect(asked()).toEqual(['x1', 'x2']);
  mockNotSaved.forEach((l) => l({ id: 'x1' }));
  expect(asked()).toEqual(['x1', 'x2', 'x3']);
  setPlayerState({ queue: queue('y'), index: 0 });
  expect(asked()).toEqual(['x1', 'x2', 'x3', 'y1', 'y2']);
  for (const id of ['y1', 'y2', 'y3', 'y4', 'y5']) await save(id);
});
