import type { Track } from '../youtube/models';
import { createSiriRequests, MAX_SONGS } from './requests';

const t = (id: string): Track => ({ kind: 'track', id, title: `T ${id}`, artists: [{ name: 'A' }, { name: 'B' }], artwork: [{ url: 'u', width: 1, height: 1 }], album: { id: 'AL', name: 'Al' } });
const setup = (offline = false) => {
  const d = {
    search: jest.fn(async (q: string) => Array.from({ length: 15 }, (_, i) => t(`${q}${i}`))),
    offlineSongs: jest.fn((_q: string) => [t('saved')]),
    isOffline: () => offline,
    favourites: () => [t('liked')],
    play: jest.fn(async (_t: Track, _m: string) => {}),
  };
  return { d, ask: createSiriRequests(d) };
};

describe('Siri requests (iOS 27)', () => {
  it('answers a search with a few songs', async () => {
    const songs = JSON.parse(await setup().ask('search', '{"query":" yellow "}'));
    expect(songs).toHaveLength(MAX_SONGS);
    expect(songs[0]).toEqual({ id: 'yellow0', title: 'T yellow0', artist: 'A, B', album: 'Al' });
  });
  it('offers favourites when no song is named, and saved songs offline', async () => {
    expect(JSON.parse(await setup().ask('search', '{}'))[0].id).toBe('liked');
    const { d, ask } = setup(true);
    expect(JSON.parse(await ask('search', '{"query":"x"}'))[0].id).toBe('saved');
    expect(d.search).not.toHaveBeenCalled();
  });
  it('plays the offered song with its artwork, and an unknown one by id', async () => {
    const { d, ask } = setup();
    await ask('search', '{"query":"a"}');
    await ask('play', '{"id":"a1","title":"x","artist":"y"}');
    expect(d.play).toHaveBeenLastCalledWith(t('a1'), 'replace');
    await ask('play', '{"id":"zz","title":"Song Z","artist":"Zed","queue":"tail"}');
    expect(d.play).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'zz', title: 'Song Z', artists: [{ name: 'Zed' }] }), 'later');
  });
  it('fails on anything else', async () => {
    await expect(setup().ask('dance', '{}')).rejects.toThrow('dance');
  });
});
