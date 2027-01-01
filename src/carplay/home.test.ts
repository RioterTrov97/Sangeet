import type { Album, Playlist, Shelf, Track } from '../youtube/models';
import { homeSections, MAX_SECTIONS, type HomeInput, type HomeItem } from './home';

const t = (id: string): Track => ({ kind: 'track', id, title: id, artists: [], artwork: [] });
const tracks = (n: number, p = 't') => Array.from({ length: n }, (_, i) => t(`${p}${i}`));
const pl = (id: string): Playlist => ({ kind: 'playlist', id, title: id, artwork: [] });
const pls = (n: number, p: string) => Array.from({ length: n }, (_, i) => pl(`${p}${i}`));
const album = (id: string): Album => ({ kind: 'album', id, title: id, artists: [], artwork: [] });
const artist = (id: string) => ({ kind: 'artist' as const, id, name: id, artwork: [] });
const mix = (id: string): HomeItem => ({ kind: 'link', id, title: id, subtitle: '', image: '', ctx: `mix:${id}` });
const feed = (n: number): Shelf[] => Array.from({ length: n }, (_, i) => ({ title: `Shelf ${i}`, items: pls(8, `f${i}-`) }));

const input = (o: Partial<HomeInput> = {}): HomeInput => ({
  signedIn: true,
  personalised: true,
  followed: true,
  quick: { title: 'Quick picks', tracks: tracks(20) },
  jump: [album('j0'), pl('j1'), pl('j2'), pl('j3'), pl('j4')],
  pinned: { title: 'Your playlists', items: pls(6, 'p') },
  made: ['a', 'b', 'c', 'd', 'e'].map(mix),
  followedNew: [album('n0'), album('n1')],
  offline: [mix('o0'), mix('o1')],
  artists: [artist('r0'), artist('r1'), artist('r2')],
  newReleases: [album('x0'), album('x1')],
  charts: pls(4, 'c'),
  feed: feed(2),
  ...o,
});
const ids = (d: HomeInput, fit?: Parameters<typeof homeSections>[1]) => homeSections(d, fit).map((s) => s.id);
const key = (i: HomeItem) => `${i.kind}-${i.id}`;

describe('homeSections', () => {
  it('has the phone order and titles', () => {
    expect(homeSections(input()).map((s) => [s.id, s.title])).toEqual([
      ['quick', 'Quick picks'],
      ['jump', 'Jump back in'],
      ['pinned', 'Your playlists'],
      ['made', 'Made for you'],
      ['followedNew', 'New from artists you follow'],
      ['offline', 'Ready offline'],
      ['artists', 'Your artists'],
      ['feed-0', 'Shelf 0'],
      ['feed-1', 'Shelf 1'],
    ]);
  });
  it('follows the phone without an account too', () => {
    const because = { title: 'Because you like x', items: tracks(4, 'b') };
    expect(ids(input({ signedIn: false, because }))).toEqual(['quick', 'jump', 'pinned', 'made', 'because', 'followedNew', 'offline', 'artists', 'feed-0', 'feed-1']);
    expect(ids(input({ signedIn: false, personalised: false, followed: false }))).toEqual(['quick', 'jump', 'pinned', 'newReleases', 'charts', 'offline']);
  });
  it('leaves empty sections out', () => {
    expect(ids(input({ jump: [], offline: [], feed: [{ title: 'Empty', items: [] }] }))).toEqual(['quick', 'pinned', 'made', 'followedNew', 'artists']);
    expect(ids(input({ quick: { title: 'Quick picks', tracks: [] }, jump: [], pinned: { title: 'Pinned', items: [] }, made: [], followedNew: [], offline: [], artists: [], feed: [] }))).toEqual([]);
  });
  it('fills the first screen and whole lines after it', () => {
    const n = (d: HomeInput, fit?: Parameters<typeof homeSections>[1]) => homeSections(d, fit).map((s) => s.cards.length);
    expect(n(input(), { first: 6 })).toEqual([6, 4, 4, 4, 2, 2, 2, 4, 4]);
    expect(n(input(), { first: 99 })[0]).toBe(6);
    expect(n(input(), { first: 6, reserved: 1 })[0]).toBe(5); // Resume is the sixth
    expect(n(input({ quick: { title: 'Q', tracks: tracks(4) } }), { first: 6, reserved: 1 })[0]).toBe(3);
    expect(n(input({ quick: { title: 'Q', tracks: tracks(1) } }))[0]).toBe(1);
  });
  it('shows nothing twice, and not the song in the player', () => {
    const d = input({
      quick: { title: 'Q', tracks: [t('t0'), t('t0'), ...tracks(9)] },
      jump: [t('t1'), t('t2'), pl('j1'), pl('p0')],
      feed: [{ title: 'Again', items: [pl('p1'), pl('j1'), ...pls(4, 'f')] }],
    });
    const shown = homeSections(d, { first: 6, hide: ['t3', undefined] }).flatMap((s) => s.cards.map(key));
    expect(new Set(shown).size).toBe(shown.length);
    expect(shown).not.toContain('track-t3');
    // The heading still opens everything.
    expect(homeSections(d)[1].items).toHaveLength(4);
  });
  it('stays within CarPlay limits', () => {
    expect(ids(input({ feed: feed(30) }))).toHaveLength(MAX_SECTIONS);
    expect(ids(input({ feed: feed(30) }), { limit: 200 })).toHaveLength(MAX_SECTIONS);
    expect(ids(input({ feed: feed(30) }), { limit: 5 })).toEqual(['quick', 'jump', 'pinned', 'made', 'followedNew']);
  });
  it('a feed that arrives later changes nothing above it', () => {
    const before = homeSections(input({ feed: [] }));
    expect(homeSections(input()).slice(0, before.length)).toEqual(before);
  });
});
