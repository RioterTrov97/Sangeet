import type { Track } from '../youtube/models';
import { createCarSearch, DEBOUNCE_MS, matchSongs, MAX_RESULTS, SEARCH_TIMEOUT_MS, type CarSearchDeps, type CarSearchRow } from './search';

const t = (id: string, title = `T ${id}`, artist = 'Artist'): Track => ({ kind: 'track', id, title, artists: [{ name: artist }], artwork: [] });

function setup(over: Partial<CarSearchDeps> = {}) {
  const mocks = {
    resolve: jest.fn((_id: string, _rows: CarSearchRow[]) => {}),
    finishSelect: jest.fn((_id: string) => {}),
    search: jest.fn(async (q: string): Promise<Track[]> => [t(`${q}1`), t(`${q}2`)]),
    offlineSongs: () => [t('d1', 'Yellow', 'Coldplay')],
    isOffline: jest.fn(() => false),
    recent: () => ['adele'],
    remember: jest.fn(),
    play: jest.fn(async (_t: Track) => {}),
    showNowPlaying: jest.fn(),
    showResults: jest.fn(),
    warn: jest.fn(),
  };
  const d = Object.assign(mocks, over) as typeof mocks;
  return { d, s: createCarSearch(d) };
}
const settle = (ms = DEBOUNCE_MS) => jest.advanceTimersByTimeAsync(ms);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('CarPlay keyboard search', () => {
  it('searches once for quick typing and answers the newest query only', async () => {
    const { d, s } = setup();
    s.onQuery('a', 'ye');
    await settle(100);
    s.onQuery('b', 'yell');
    await settle();
    expect(d.search).toHaveBeenCalledTimes(1);
    expect(d.search).toHaveBeenCalledWith('yell');
    expect(d.resolve).toHaveBeenCalledTimes(1);
    expect(d.resolve).toHaveBeenCalledWith('b', [expect.objectContaining({ id: 'song:yell1' }), expect.objectContaining({ id: 'song:yell2' })]);
  });

  it('drops a slow answer to an older query', async () => {
    let slow: (v: Track[]) => void = () => {};
    const search = jest.fn((q: string) => (q === 'old' ? new Promise<Track[]>((r) => (slow = r)) : Promise.resolve([t('new')])));
    const { d, s } = setup({ search });
    s.onQuery('a', 'old');
    await settle();
    s.onQuery('b', 'new');
    await settle();
    slow([t('old')]);
    await settle();
    expect(d.resolve.mock.calls.map((c) => c[0])).toEqual(['b']);
    await s.onSelect('sel', 'song:new');
    expect(d.play).toHaveBeenCalledWith(expect.objectContaining({ id: 'new' }));
  });

  it('shows the Siri tip for an empty field without recent searches, only where Siri works', () => {
    const { d, s } = setup({ recent: () => [], siri: true });
    s.onQuery('a', '');
    expect(d.resolve).toHaveBeenCalledWith('a', [expect.objectContaining({ id: '', title: expect.stringContaining('Hey Siri') })]);
    const off = setup({ recent: () => [] });
    off.s.onQuery('a', '');
    expect(off.d.resolve).toHaveBeenCalledWith('a', []);
  });

  it('shows recent searches for an empty field, and plays the top song of one', async () => {
    const { d, s } = setup();
    s.onQuery('a', '  ');
    expect(d.resolve).toHaveBeenCalledWith('a', [expect.objectContaining({ id: 'recent:adele' })]);
    await s.onSelect('sel', 'recent:adele');
    expect(d.play).toHaveBeenCalledWith(expect.objectContaining({ id: 'adele1' }));
  });

  it('says so when nothing is found, on failure and on timeout, with rows that cannot be played', async () => {
    const none = setup({ search: async () => [] });
    none.s.onQuery('a', 'zzz');
    await settle();
    expect(none.d.resolve).toHaveBeenCalledWith('a', [expect.objectContaining({ id: '', title: 'No songs found' })]);

    const hung = setup({ search: () => new Promise(() => {}) });
    hung.s.onQuery('a', 'zzz');
    await settle(DEBOUNCE_MS + SEARCH_TIMEOUT_MS);
    expect(hung.d.resolve).toHaveBeenCalledWith('a', [expect.objectContaining({ id: '', title: "Couldn't search" })]);
  });

  it('offline: finds saved songs without the network', async () => {
    const { d, s } = setup({ isOffline: jest.fn(() => true) });
    s.onQuery('a', 'cold yell');
    await settle();
    expect(d.search).not.toHaveBeenCalled();
    expect(d.resolve).toHaveBeenCalledWith('a', [expect.objectContaining({ id: 'song:d1' })]);
    s.onQuery('b', 'other');
    await settle();
    expect(d.resolve).toHaveBeenLastCalledWith('b', [expect.objectContaining({ title: "You're offline" })]);
  });

  it('a tapped song plays, is remembered, and always releases the row', async () => {
    const { d, s } = setup();
    s.onQuery('a', 'hello');
    await settle();
    await s.onSelect('ok', 'song:hello2');
    expect(d.remember).toHaveBeenCalledWith('hello');
    expect(d.showNowPlaying).toHaveBeenCalled();
    d.play.mockRejectedValueOnce(new Error('boom'));
    await s.onSelect('bad', 'song:hello1');
    await s.onSelect('gone', 'song:unknown');
    expect(d.finishSelect.mock.calls.map((c) => c[0])).toEqual(['ok', 'bad', 'gone']);
    expect(d.showNowPlaying).toHaveBeenCalledTimes(1);
  });

  it('the Search key opens the list, reusing the results on screen', async () => {
    const { d, s } = setup();
    s.onQuery('a', 'hello');
    await settle();
    await s.onSubmit('hello ');
    expect(d.search).toHaveBeenCalledTimes(1);
    expect(d.showResults).toHaveBeenCalledWith('hello', [expect.objectContaining({ id: 'hello1' }), expect.objectContaining({ id: 'hello2' })]);
  });

  it('caps the rows', async () => {
    const { d, s } = setup({ search: async () => Array.from({ length: 40 }, (_, i) => t(`x${i}`)) });
    s.onQuery('a', 'x');
    await settle();
    expect(d.resolve.mock.calls[0][1]).toHaveLength(MAX_RESULTS);
  });
});

it('matchSongs needs every word and lists a song once', () => {
  const songs = [t('1', 'Yellow', 'Coldplay'), t('1', 'Yellow', 'Coldplay'), t('2', 'Yellow Submarine', 'The Beatles')];
  expect(matchSongs('yellow cold', songs).map((x) => x.id)).toEqual(['1']);
});
