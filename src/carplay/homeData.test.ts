import type { Shelf, Track } from '../youtube/models';
import { heldQuick, homeInput, releaseQuick } from './homeData';

const t = (id: string): Track => ({ kind: 'track', id, title: id, artists: [{ id: 'A1', name: 'Ann' }], artwork: [{ url: `https://x/${id}`, width: 60, height: 60 }] });
const pl = (id: string, title = id) => ({ kind: 'playlist' as const, id, title, artwork: [] });

const mockState = {
  auth: 'signedIn',
  net: { connected: true, wifi: true, forcedOffline: false },
  pins: [] as string[],
  last: {} as Record<string, number>,
  plays: [] as { track: Track; playedAt: number }[],
  library: { liked: [] as Track[], saved: [] as unknown[], savedAt: {}, playlists: [] as unknown[] },
  groups: [] as unknown[],
};
jest.mock('../auth/store', () => ({ useAuth: { getState: () => ({ status: mockState.auth }) } }));
jest.mock('../downloads/manager', () => ({ downloadedCollections: () => mockState.groups, downloadedTracks: () => [] }));
jest.mock('../downloads/net', () => ({ useNet: { getState: () => mockState.net } }));
jest.mock('../library/artistPictures', () => ({ withPicture: (a: unknown) => a }));
jest.mock('../library/pins', () => ({ usePins: { getState: () => ({ keys: mockState.pins }) } }));
jest.mock('../library/store', () => ({ followedArtists: () => [], lastPlayedBySource: () => mockState.last, libraryState: () => mockState.library }));
jest.mock('../local/wording', () => ({ ON_THIS_DEVICE: 'On this iPhone' }));
jest.mock('../mixes', () => ({ listMixes: () => ['new-to-you', 'most-played', 'time-of-day'].map((id) => ({ id, title: id, subtitle: 's', count: 5, artwork: [] })) }));
jest.mock('../player/history', () => ({ getHistory: () => mockState.plays.map((p) => p.track), getPlays: () => mockState.plays, mergeHistory: (a: Track[]) => a }));
jest.mock('../util/log', () => ({ log: jest.fn(), logWarn: jest.fn() }));
jest.mock('../util/storage', () => ({ getJson: () => ({}) }));
jest.mock('../youtube/api', () => ({ getArtist: jest.fn(), getCharts: jest.fn(async () => ({ playlists: [] })), getExplore: jest.fn(async () => ({ topSongs: [] })), getUpNext: jest.fn(async () => []) }));
jest.mock('../youtube/queries', () => ({ deviceRegion: () => 'AU' }));
jest.mock('../youtube/queryClient', () => ({ queryClient: { getQueryData: () => undefined, getQueryState: () => undefined, fetchQuery: jest.fn(async () => undefined) } }));

const feed: Shelf[] = [
  { title: 'Quick picks', items: [t('q1'), t('q2')] },
  { title: 'Mixed for you', items: [pl('RD1', 'My Supermix'), pl('RD2', 'My Mix 1')] },
  { title: 'Listen again', items: [pl('LA')] },
  { title: 'Fresh finds', items: [pl('F1')] },
];
const none = () => {};

beforeEach(() => {
  releaseQuick();
  Object.assign(mockState, { auth: 'signedIn', net: { connected: true, wifi: true, forcedOffline: false }, pins: [], last: {}, plays: [], groups: [], library: { liked: [], saved: [], savedAt: {}, playlists: [] } });
});

describe('homeInput', () => {
  it('sorts the feed into the phone sections', () => {
    const d = homeInput(feed, none);
    expect(d.quick.tracks.map((x) => x.id)).toEqual(['q1', 'q2']);
    expect(d.jump.map((x) => x.id)).toEqual(['LA']);
    expect(d.made.map((x) => x.id)).toEqual(['RD1', 'mix-time-of-day', 'mix-most-played', 'RD2']);
    expect(d.made[0]).toMatchObject({ title: 'Your Supermix', subtitle: 'Made by YouTube Music' });
    expect(d.feed.map((s) => s.title)).toEqual(['Fresh finds']);
  });
  it('works without a feed, from what was played here', () => {
    mockState.plays = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ track: t(id), playedAt: Date.now() - i }));
    const d = homeInput(undefined, none);
    expect(d.quick.tracks.length).toBeGreaterThan(0);
    expect(d.made[0]).toMatchObject({ title: 'Ann Mix', ctx: 'artistmix:A1' });
  });
  it('keeps the songs while the car is connected, and takes new ones after', () => {
    homeInput(feed, none);
    const fresh: Shelf[] = [{ title: 'Quick picks', items: [t('new')] }];
    expect(homeInput(fresh, none).quick.tracks.map((x) => x.id)).toEqual(['q1', 'q2']);
    releaseQuick();
    expect(homeInput(fresh, none).quick.tracks.map((x) => x.id)).toEqual(['new']);
    expect(heldQuick().map((x) => x.id)).toEqual(['new']);
  });
  it('does not keep the songs of an account that signed out', () => {
    homeInput(feed, none);
    mockState.auth = 'anon';
    homeInput(feed, none);
    expect(homeInput(feed, none).signedIn).toBe(false);
  });
  it('shows pins, or the playlists without any', () => {
    mockState.library.playlists = [{ id: 'L1', name: 'Mine', count: 3, art: [], updatedAt: 5, createdAt: 1 }];
    expect(homeInput(feed, none).pinned).toMatchObject({ title: 'Your playlists', items: [{ id: 'local:L1', title: 'Mine', subtitle: '3 songs' }] });
    mockState.pins = ['liked', 'local-L1', 'gone'];
    expect(homeInput(feed, none).pinned).toMatchObject({ title: 'Pinned', items: [{ id: 'liked' }, { id: 'local:L1' }] });
  });
  it('knows playlists that were played from CarPlay before', () => {
    mockState.library.playlists = [{ id: 'L1', name: 'Mine', count: 3, art: [], updatedAt: 5, createdAt: 1 }];
    mockState.last = { 'playlist:local:L1': 2, 'local:L1': 1 };
    expect(homeInput(undefined, none).jump.map((x) => x.id)).toEqual(['local:L1']);
  });
  it('offers downloads on mobile data and without a connection', () => {
    mockState.groups = [{ kind: 'playlist', id: 'PL', name: 'Saved', trackIds: ['a', 'b'] }];
    expect(homeInput(feed, none).offline).toEqual([]);
    mockState.net.wifi = false;
    expect(homeInput(feed, none).offline).toMatchObject([{ title: 'Saved', subtitle: '2 songs', ctx: 'dg:playlist:PL', open: 'dgroup:playlist:PL' }]);
  });
});
