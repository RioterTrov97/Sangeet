import type { Album, Playlist, Shelf, Track } from '../youtube/models';
import { accountFeed, dedupeInto, findSupermix, filterFeed, homeMixes, homeOrder, itemKey, mergeReleases, mixQuickPicks, quickSongs, splitReleases, uniqueItems, ytQuickPicks } from './layout';

const art = [{ url: 'u', width: 1, height: 1 }];
const tr = (id: string, withArt = true): Track => ({ kind: 'track', id, title: id, artists: [{ id: 'UC', name: 'A' }], artwork: withArt ? art : [] });
const al = (id: string, year?: string): Album => ({ kind: 'album', id, title: id, artists: [], artwork: art, year });
const ids = (l: { id: string }[]) => l.map((x) => x.id);
const many = (p: string, n: number) => Array.from({ length: n }, (_, i) => tr(`${p}${i}`));

describe('quick picks', () => {
  it('finds the YT shelf', () => {
    expect(ytQuickPicks([{ title: 'Mix', items: [tr('x')] }, { title: 'Quick picks', items: [tr('q')] }])).toHaveLength(1);
    expect(ytQuickPicks(undefined)).toEqual([]);
  });
  it('default: YT items, falling back to trending, skipping artless, max 8', () => {
    const base = { personalised: false, recent: [], top: [], followed: [] };
    expect(ids(mixQuickPicks({ ...base, yt: [...many('q', 12), tr('noart', false)], trending: [] }))).toEqual(many('q', 8).map((t) => t.id));
    expect(ids(mixQuickPicks({ ...base, yt: [], trending: many('t', 3) }))).toEqual(['t0', 't1', 't2']);
  });
  it('personalised: interleaves recent/top/followed/yt and dedupes', () => {
    const out = mixQuickPicks({ yt: [tr('y0'), tr('r0')], trending: [], personalised: true, recent: [tr('r0'), tr('r1')], top: [tr('r0'), tr('t0')], followed: [tr('f0')] });
    expect(ids(out)).toEqual(['r0', 'f0', 'y0', 'r1', 't0']);
    expect(new Set(ids(out)).size).toBe(out.length);
  });
  it('avoids top-song ids when enough remain, else tops up with them', () => {
    const yt = many('q', 10);
    const avoid = new Set([itemKey(yt[0]), itemKey(yt[1])]);
    expect(ids(mixQuickPicks({ yt, trending: [], personalised: false, recent: [], top: [], followed: [], avoid }))[0]).toBe('q2');
    expect(ids(mixQuickPicks({ yt: many('q', 7), trending: [], personalised: false, recent: [], top: [], followed: [], avoid }))).toHaveLength(7);
  });
});

describe('merge & dedupe', () => {
  it('merges releases newest first, mixing kinds, capped', () => {
    const out = mergeReleases([al('a1', '2023'), al('a2', '2025')], [al('s1', '2025'), al('s2', '2024')], 3);
    expect(ids(out)).toEqual(['s1', 'a2', 's2']);
    expect(ids(mergeReleases([al('a', '2024')], [al('a', '2024')]))).toEqual(['a']);
  });
  it('uniqueItems keeps first', () => expect(ids(uniqueItems([tr('a'), tr('a'), tr('b')]))).toEqual(['a', 'b']));
  it('dedupeInto drops seen items and claims the rest', () => {
    const seen = new Set([itemKey(tr('a'))]);
    expect(ids(dedupeInto(many('x', 5).concat(tr('a')), seen))).toEqual(['x0', 'x1', 'x2', 'x3', 'x4']);
    expect(seen.has(itemKey(tr('x0')))).toBe(true);
  });
  it('dedupeInto keeps the original when too little would remain', () => {
    const seen = new Set([itemKey(tr('a')), itemKey(tr('b'))]);
    expect(ids(dedupeInto([tr('a'), tr('b'), tr('c'), tr('d')], seen, { min: 3 }))).toEqual(['a', 'b', 'c', 'd']);
  });
  it('dedupeInto caps', () => expect(dedupeInto(many('x', 20), new Set(), { max: 10 })).toHaveLength(10));
});

describe('feed filtering', () => {
  it('drops duplicate/own/empty shelves and repeated items', () => {
    const feed: Shelf[] = [
      { title: 'Quick picks', items: many('q', 5) },
      { title: 'Trending songs', items: many('t', 5) },
      { title: 'Empty', items: [] },
      { title: 'Mixed for you', items: many('m', 5) },
      { title: 'Mixed for you', items: many('n', 5) },
      { title: 'Chill', items: [...many('m', 2), ...many('c', 4)] },
    ];
    const seen = new Set([itemKey(tr('m0')), itemKey(tr('m1'))]);
    const out = filterFeed(feed, seen);
    expect(out.map((s) => s.title)).toEqual(['Mixed for you', 'Chill']);
    expect(ids(out[1].items)).toEqual(['c0', 'c1', 'c2', 'c3']);
  });
});

describe('order', () => {
  const base = { signedIn: false, personalised: false, followed: false };
  it('songs lead for everyone', () => {
    for (const signedIn of [true, false]) for (const personalised of [true, false]) for (const followed of [true, false]) expect(homeOrder({ signedIn, personalised, followed })[0]).toBe('quick');
  });
  it('signed in', () => expect(homeOrder({ ...base, signedIn: true })).toEqual(['quick', 'hero', 'jump', 'pinned', 'made', 'followedNew', 'offline', 'artists', 'feed']));
  it('no account, after some listening: adds one Because row', () => expect(homeOrder({ ...base, personalised: true })).toEqual(['quick', 'hero', 'jump', 'pinned', 'made', 'because', 'followedNew', 'offline', 'artists', 'feed']));
  it('first open: the picker, until artists are followed', () => {
    expect(homeOrder(base)).toEqual(['quick', 'pick', 'jump', 'pinned', 'newReleases', 'charts', 'offline', 'signin']);
    expect(homeOrder({ ...base, followed: true }).slice(0, 3)).toEqual(['quick', 'followedNew', 'artists']);
    expect(homeOrder({ ...base, followed: true })).not.toContain('pick');
  });
});

it('homeMixes: fixed order, only those that exist, never the clean-up list', () => {
  expect(homeMixes(['most-played', 'skipped', 'new-to-you', 'time-of-day'].map((id) => ({ id }))).map((m) => m.id)).toEqual(['time-of-day', 'most-played']);
  expect(homeMixes([])).toEqual([]);
});

it('splitReleases: albums lead the large cards, nothing twice', () => {
  const out = splitReleases([al('a1'), al('a2')], [al('s1'), al('a1'), ...Array.from({ length: 12 }, (_, i) => al(`x${i}`))], 3);
  expect(ids(out.spotlight)).toEqual(['a1', 'a2', 's1', 'x0', 'x1', 'x2']);
  expect(ids(out.rest)).toEqual(['x3', 'x4', 'x5']);
});

describe('quick songs', () => {
  const none = { yt: [], popular: [], recent: [], top: [], followed: [], signedIn: false, personalised: false };
  it('signed in: YouTube picks first (songs only), then recent, capped', () => {
    const out = quickSongs({ ...none, signedIn: true, yt: [al('album'), ...many('q', 3), tr('noart', false)], recent: [tr('q1'), tr('r0')] });
    expect(out.title).toBe('Quick picks');
    expect(ids(out.tracks)).toEqual(['q0', 'q1', 'q2', 'r0']);
    expect(quickSongs({ ...none, signedIn: true, yt: many('q', 30) }).tracks).toHaveLength(20);
  });
  it('first open: popular songs', () => {
    const out = quickSongs({ ...none, popular: many('p', 3), yt: many('q', 2), recent: many('r', 2) });
    expect(out.title).toBe('Popular right now');
    expect(ids(out.tracks)).toEqual(['p0', 'p1', 'p2', 'q0', 'q1']);
  });
  it('after picking artists: their songs join before anything was played', () => {
    const out = quickSongs({ ...none, followed: many('f', 2), popular: many('p', 2) });
    expect(out.title).toBe('Quick picks');
    expect(ids(out.tracks)).toEqual(['f0', 'p0', 'f1', 'p1']);
  });
  it('after some listening: recent, most played, followed and picks in turn, no repeats', () => {
    const out = quickSongs({ ...none, personalised: true, recent: many('r', 2), top: [tr('r0'), tr('t0')], followed: [tr('f0')], yt: [tr('q0')] });
    expect(ids(out.tracks)).toEqual(['r0', 'f0', 'q0', 'r1', 't0']);
  });
});

describe('signed in', () => {
  const base = { trending: [], personalised: true, top: [], followed: [], signedIn: true };
  it('quick picks: YT first, all of them up to 20, local recent fills gaps', () => {
    const out = mixQuickPicks({ ...base, yt: many('q', 25), recent: many('r', 3) });
    expect(ids(out)).toEqual(many('q', 20).map((t) => t.id));
    const few = mixQuickPicks({ ...base, yt: many('q', 3).concat(tr('noart', false)), recent: [tr('q1'), tr('r0')] });
    expect(ids(few)).toEqual(['q0', 'q1', 'q2', 'r0']);
  });
  it('falls back to the normal mix without YT quick picks', () => {
    expect(mixQuickPicks({ ...base, yt: [], recent: many('r', 2) }).length).toBeGreaterThan(0);
  });
  it('account feed: Listen again and mixes are handed over, the rest stays in order', () => {
    const pl = (id: string, title = id): Playlist => ({ kind: 'playlist', id, title, artwork: art });
    const feed: Shelf[] = [
      { title: 'Quick picks', items: many('q', 5) },
      { title: 'Listen again', items: [al('a'), tr('l0'), al('a')] },
      { title: 'Mixed for you', items: [pl('s', 'Your Supermix'), pl('m1')] },
      { title: 'Mixed for you', items: many('n', 5) },
      { title: 'Empty', items: [] },
      { title: 'Albums for you', items: [al('b'), al('b')] },
      { title: 'Mixtapes', items: [pl('t')] },
      { title: 'Music mix videos', items: [tr('v'), pl('p')] },
    ];
    const out = accountFeed(feed);
    expect(out.shelves.map((s) => s.title)).toEqual(['Albums for you', 'Mixtapes', 'Music mix videos']);
    expect(ids(out.shelves[0].items)).toEqual(['b']);
    expect(ids(out.listenAgain)).toEqual(['a', 'l0']);
    expect(ids(out.mixes)).toEqual(['m1']); // the Supermix is the large card
  });
  it('supermix finder', () => {
    const pl = (id: string, title: string): Shelf['items'][number] => ({ kind: 'playlist', id, title, artwork: art });
    const feed: Shelf[] = [
      { title: 'Mixed for you', items: [pl('m1', 'My Mix 1'), pl('m2', 'My Mix 2')] },
      { title: 'Other', items: [tr('x'), pl('s', 'Your Supermix')] },
    ];
    expect(findSupermix(feed)?.id).toBe('s');
    expect(findSupermix([feed[0]])?.id).toBe('m1');
    expect(findSupermix([{ title: 'Chill', items: [pl('c', 'Chill')] }])).toBeUndefined();
  });
});
