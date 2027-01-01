import type { Album, AlbumPage, ArtistPage, Playlist, Shelf, Track } from '../youtube/models';
import type { HomeItem, HomeSection } from './home';
import {
  MAX_ROWS,
  SIRI_TIP,
  buildAlbum,
  buildArtist,
  buildAutoSaved,
  buildDownloads,
  buildHome,
  buildLibrary,
  buildLibraryAlbums,
  buildLibraryArtists,
  buildLibraryPlaylists,
  buildLiked,
  buildNoKeyboard,
  buildOffline,
  buildPlaylist,
  buildRecents,
  buildRoot,
  buildSearch,
  SEARCH_TAB,
  buildSearchFailed,
  buildSearchResults,
  buildShelf,
  count,
  homeCardCount,
  parseOpenId,
  parseRowId,
  quickPicks,
} from './templates';

const art = [{ url: 'https://x/y=w60-h60', width: 60, height: 60 }];
const t = (id: string): Track => ({ kind: 'track', id, title: `T ${id}`, artists: [{ id: 'A1', name: 'Artist' }], artwork: art, album: { id: 'AL1', name: 'Alb' } });
const tracks = (n: number) => Array.from({ length: n }, (_, i) => t(`t${i}`));
const album = (id: string): Album => ({ kind: 'album', id, title: `Album ${id}`, artists: [{ name: 'Artist' }], artwork: art, year: '2020' });
const pl = (id: string): Playlist => ({ kind: 'playlist', id, title: `PL ${id}`, artwork: art });

const shelves: Shelf[] = [
  { title: 'Listen again', items: [album('a1'), pl('p1'), t('x')] },
  { title: 'Quick picks', items: tracks(20) },
  { title: 'Mixed for you', items: [pl('p2'), pl('p3')] },
];

const rows = (tpl: { sections?: { items: unknown[] }[] }) => tpl.sections!.flatMap((s) => s.items) as any[];

describe('buildDownloads with data', () => {
  const tr = (id: string): Track => ({ kind: 'track', id, title: id, artists: [], artwork: [] });
  const many = (n: number, p: string) => Array.from({ length: n }, (_, i) => tr(`${p}${i}`));
  const headers = (tpl: any) => tpl.sections.map((s: any) => s.header);
  const ids = (tpl: any) => tpl.sections.flatMap((s: any) => s.items.map((i: any) => i.id));

  it('has two cards, then what was downloaded and what was saved automatically', () => {
    const group = (kind: string, count: number) => ({ kind, id: kind, name: kind, count, artwork: [] });
    const tpl: any = buildDownloads({ tracks: [tr('a'), tr('b')], auto: [tr('c')], total: 3, groups: [group('album', 2), group('liked', 1), group('mix', 5)] });
    expect(tpl.sections[0].items[0].elements).toEqual([
      { id: 'shufflectx:offline', title: 'Shuffle all', subtitle: '3 songs', image: 'shuffle' },
      { id: 'open:autosaved:all', title: 'Saved automatically', subtitle: '1 song', image: 'clock.arrow.circlepath', loadTemplate: true, accessorySymbol: 'chevron.right' },
    ]);
    expect(headers(tpl)).toEqual([undefined, 'Albums and playlists', 'Downloaded songs', 'Saved automatically']);
    expect(tpl.sections[1].items.map((r: any) => [r.id, r.subtitle])).toEqual([
      ['open:dgroup:album:album', 'Album · 2 songs'],
      ['open:dgroup:liked:liked', '1 song'],
      ['open:dgroup:mix:mix', 'Mix · 5 songs'],
    ]);
    expect(ids(tpl).slice(4)).toEqual(['track:downloads:a', 'track:downloads:b', 'track:autosaved:c']);
  });
  it('leaves out what there is none of', () => {
    const manual: any = buildDownloads({ tracks: [tr('a')], auto: [], total: 1, groups: [] });
    expect(manual.sections[0].items[0].elements).toHaveLength(1);
    expect(headers(manual)).toEqual([undefined, 'Downloaded songs']);
    expect(headers(buildDownloads({ tracks: [], auto: [tr('a')], total: 1, groups: [] }))).toEqual([undefined, 'Saved automatically']);
  });
  it('stays within the limit of the car, with room for both kinds', () => {
    const d = { tracks: many(200, 'd'), auto: many(200, 'a'), total: 400, groups: [] };
    for (const limit of [12, 100, 500]) {
      const tpl = buildDownloads(d, true, limit);
      expect(ids(tpl)).toHaveLength(Math.min(limit, MAX_ROWS));
      expect(headers(tpl)).toEqual([undefined, 'Downloaded songs', 'Saved automatically']);
    }
    expect(ids(buildDownloads({ ...d, auto: many(2, 'a') })).filter((i: string) => i.startsWith('track:autosaved'))).toHaveLength(2);
  });
  it('are rows before iOS 26, with an arrow on the one that opens a list', () => {
    const tpl: any = buildDownloads({ tracks: [tr('a')], auto: [tr('b')], total: 2, groups: [] }, false);
    expect(tpl.sections[0].items.map((r: any) => [r.title, r.accessory, r.accessorySymbol])).toEqual([['Shuffle all', 'none', undefined], ['Saved automatically', 'disclosure', undefined]]);
  });
});

describe('coloured tops', () => {
  const top = (x: ReturnType<typeof buildAlbum>) => x.detailsHeader;
  it('carry the cover, the name and the same two buttons as the cards they stand for', () => {
    const a = buildAlbum({ album: album('a1'), tracks: tracks(3) });
    expect(top(a)).toMatchObject({ title: a.title, subtitle: expect.stringContaining('3 songs'), replaces: 1 });
    expect(top(a)!.buttons.map((b) => b.id)).toEqual(rows(a)[0].elements.map((e: any) => e.id));
    expect(top(a)!.image).toMatch(/^http/);
    expect(top(buildPlaylist('p', 'P', tracks(2), true, { artwork: art, what: 'Mix' }))!.subtitle).toBe('Mix · 2 songs');
  });
  it("show the artist's picture from the phone", () => {
    const page: ArtistPage = { artist: { kind: 'artist', id: 'ar', name: 'Ar', artwork: art }, topSongs: tracks(2), albums: [], singles: [], related: [], shelves: [] };
    expect(top(buildArtist(page, true, [{ url: 'https://x.test/phone.jpg', width: 1, height: 1 }]))!.image).toContain('phone.jpg');
    expect(top(buildArtist({ ...page, topSongs: [] }))).toBeUndefined();
  });
  it('are left out without a cover or songs, and for Liked Songs', () => {
    expect(top(buildPlaylist('p', 'P', tracks(2)))).toBeUndefined();
    expect(top(buildPlaylist('p', 'P', [], true, { artwork: art }))).toBeUndefined();
    expect(top(buildLiked(tracks(2)))).toBeUndefined();
  });
});

describe('buildRoot', () => {
  it('has 4 lazy tabs, with Search in place of Recents when the car has a keyboard', () => {
    const r = buildRoot(true);
    expect(r.templates.length).toBeLessThanOrEqual(4);
    expect(r.templates.map((x) => x.id)).toEqual(['home', 'search', 'library', 'downloads']);
    expect(r.templates.every((x) => x.type === 'list' && x.lazy)).toBe(true);
    // Our own symbols: Apple's system search tab would replace the keyboard icon.
    expect((r.templates[1] as any).tab).toEqual({ image: 'keyboard' });
    // A title would hide the icon from iOS 26 on.
    expect(r.templates.map((x) => (x as any).tab.title)).toEqual([undefined, undefined, undefined, undefined]);
    expect(buildRoot(true, false).templates.map((x) => (x as any).tab.title)).toEqual(['Home', 'Search', 'Library', 'Downloads']);
    expect(buildRoot(false).templates.map((x) => x.id)).toEqual(['home', 'library', 'downloads', 'recents']);
    expect(r.nowPlaying).toMatchObject({ upNext: true });
  });
});

const content = (tpl: ReturnType<typeof buildHome>) => rows(tpl);

describe('search rows', () => {
  it('the Search tab opens the keyboard from a card, then lists the newest searches', () => {
    const qs = Array.from({ length: 12 }, (_, i) => `q: ${i}`);
    expect(buildRoot(true).templates[SEARCH_TAB].id).toBe('search');
    const [card, ...recent] = rows(buildSearch(qs));
    expect(card).toMatchObject({ type: 'imageRow', style: 'condensed', elements: [{ id: 'find', title: 'Search', image: 'keyboard' }] });
    expect(parseRowId(card.elements[0].id)).toEqual({ kind: 'find' });
    expect(recent).toHaveLength(6);
    expect(recent[0].loadTemplate).toBe(true);
    expect(parseOpenId(recent[0].id)).toEqual({ what: 'search', id: 'q: 0' });
    expect(buildSearch([]).sections).toHaveLength(1);
    expect(rows(buildSearch([], false))[0]).toMatchObject({ id: 'find', title: 'Search' });
  });
  it('with the fallback button the card is left out', () => {
    expect(rows(buildSearch(['a', 'b'], true, true)).map((r) => r.id)).toEqual(['open:search:a', 'open:search:b']);
    expect(rows(buildSearch([], true, true)).map((r) => r.id)).toEqual(['info']);
  });
  it('results map back to their song, also when the query has a colon', () => {
    const r = rows(buildSearchResults('re: stacks', [t('v1')]))[0];
    expect(parseRowId(r.id)).toEqual({ kind: 'track', ctx: 'search:re: stacks', videoId: 'v1' });
    expect(parseRowId(rows(buildSearchResults('x', []))[0].id)).toEqual({ kind: 'info' });
  });
  it('without the keyboard it offers recent searches', () => {
    expect(rows(buildNoKeyboard(['adele'], true)).map((r) => r.id)).toEqual(['info', 'open:search:adele']);
    expect(rows(buildNoKeyboard([], true))[0].subtitle).toBeUndefined();
    expect(rows(buildNoKeyboard([], true, true))[0].subtitle).toBe(SIRI_TIP);
  });
});

const section = (id: string, title: string, items: HomeItem[]): HomeSection => ({ id, title, items, cards: items.slice(0, 4) });
const mix: HomeItem = { kind: 'link', id: 'mix-timed', title: 'Mix', subtitle: 'Songs', image: 'music.note', ctx: 'mix:timed', open: 'mix:timed' };
const radio: HomeItem = { kind: 'link', id: 'artistmix-A1', title: 'Artist Mix', subtitle: 'Artist radio', image: 'music.note', ctx: 'artistmix:A1' };
const artistCard = { kind: 'artist' as const, id: 'ar', name: 'Ar', artwork: art };
const home: HomeSection[] = [section('quick', 'Quick picks', tracks(20)), section('jump', 'Jump back in', [album('a1'), pl('p1'), artistCard, t('x')]), section('made', 'Made for you', [mix, radio])];

describe('buildHome', () => {
  it('draws each section as cards under a heading that opens it', () => {
    const r = content(buildHome({ sections: home }));
    expect(r.map((x) => [x.title, x.id, x.style, x.elements.length])).toEqual([
      ['Quick picks', 'open:shelf:quick', 'condensed', 4],
      ['Jump back in', 'open:shelf:jump', 'condensed', 4],
      ['Made for you', 'open:shelf:made', 'condensed', 2],
    ]);
    expect(r[0].elements[0].id).toBe('track:home:quick:t0');
    expect(r[1].elements[0]).toMatchObject({ id: 'open:album:a1', loadTemplate: true });
    expect(r[1].elements[1]).toMatchObject({ id: 'playctx:playlist:p1' });
    expect(r[1].elements[1].loadTemplate).toBeUndefined();
    expect(r[2].elements.map((e: any) => e.id)).toEqual(['playctx:mix:timed', 'playctx:artistmix:A1']);
  });
  it('puts Resume first, also when there are no songs under it', () => {
    expect(content(buildHome({ sections: home, resume: t('r') }))[0].elements[0]).toMatchObject({ id: 'resume', accessorySymbol: 'play.fill' });
    expect(content(buildHome({ sections: home.slice(1), resume: t('r') })).map((x) => x.id)).toEqual(['open:recents:all', 'open:shelf:jump', 'open:shelf:made']);
  });
  it('lists Recent searches last when there is no Search tab', () => {
    const tpl = buildHome({ sections: home, recentSearches: Array.from({ length: 12 }, (_, i) => `q${i}`) });
    const sec = (tpl.sections as any[]).at(-1);
    expect([sec.header, sec.items.length]).toEqual(['Recent searches', 6]);
    expect(content(buildHome({ sections: home })).some((r) => r.id.startsWith('open:search'))).toBe(false);
  });
  it('explains an empty Home', () => {
    expect(content(buildHome({ sections: [], offline: true }))[0]).toMatchObject({ id: 'retry:home', title: "You're offline" });
    expect(content(buildHome({ sections: [] }))[0]).toMatchObject({ id: 'retry:home', title: 'Nothing here yet' });
  });
  it('a heading opens everything: songs play, the rest opens, an artist mix plays', () => {
    expect(rows(buildShelf('made', 'Made for you', [t('a'), pl('p1'), mix, radio], 'home:made')).map((r) => r.id)).toEqual(['track:home:made:a', 'open:playlist:p1', 'open:mix:timed', 'playctx:artistmix:A1']);
  });
  it('a mix, a download and a playlist play from their own context', () => {
    expect(rows(buildPlaylist('mix:timed', 'Mix', tracks(1), true, { ctx: 'mix:timed' }))[1].id).toBe('track:mix:timed:t0');
    expect(rows(buildPlaylist('PL', 'P', tracks(1)))[1].id).toBe('track:playlist:PL:t0');
  });
});

describe('homeCardCount', () => {
  const on = (height: number, textScale = 1, maxCards = 24) => homeCardCount({ height, textScale, maxCards });
  it('fills the measured car screen with three lines', () => {
    expect([on(240, 1.09), on(240, 1), on(240, 0.8)]).toEqual([6, 6, 6]);
    expect(on(240, 1.3)).toBe(4);
  });
  it('is careful on other screens, and shows two lines when it knows nothing', () => {
    expect([160, 200, 230, 231, 480, 720].map((h) => on(h))).toEqual([4, 4, 4, 6, 6, 6]);
    expect([homeCardCount(), homeCardCount(null), on(0), on(NaN), on(480, 1, 0)]).toEqual([4, 4, 4, 4, 4]);
  });
});

describe('quickPicks', () => {
  it('finds the Quick picks shelf, else the first track-heavy shelf', () => {
    expect(quickPicks(shelves)?.ctx).toBe('home:1');
    expect(quickPicks([{ title: 'Mix', items: tracks(4) }])?.ctx).toBe('home:0');
    expect(quickPicks([{ title: 'Albums', items: [album('a')] }])).toBeUndefined();
  });
});

describe('lists', () => {
  it('Recents caps at 100 rows and tags the context', () => {
    const tpl = buildRecents(tracks(150));
    expect(rows(tpl)).toHaveLength(MAX_ROWS);
    expect(rows(tpl)[0]).toMatchObject({ id: 'track:recents:t0', trackId: 't0' });
  });

  it('Downloads is a placeholder', () => {
    expect(rows(buildDownloads())).toEqual([]);
    expect(buildDownloads().emptyTitle).toBe('No downloads yet');
  });

  it('Library offers albums/artists derived from history and hides what is empty', () => {
    const none = buildLibrary({ liked: [], recentAlbums: [], recentArtists: [] });
    expect(rows(none)).toEqual([]);
    expect(none.emptyTitle).toBeTruthy();
    const full = rows(buildLibrary({ liked: tracks(2), recentAlbums: [{ id: 'a', name: 'A', artwork: art }], recentArtists: [{ id: 'b', name: 'B', artwork: art }] }));
    expect(full[0]).toMatchObject({ id: 'open:liked:all', loadTemplate: true });
    expect(full.map((r) => r.id)).toEqual(['open:liked:all', 'open:library:albums', 'open:library:artists']);
    // Recently played is here while the Search tab has the place of Recents.
    expect(rows(buildLibrary({ liked: [], recentAlbums: [], recentArtists: [], recents: 3 }))[0]).toMatchObject({ id: 'open:recents:all', subtitle: '3 songs' });
  });

  it('Album template has Play/Shuffle rows then tracks', () => {
    const page: AlbumPage = { album: album('a1'), tracks: tracks(3) };
    const r = rows(buildAlbum(page));
    expect(r[0].elements.map((x: any) => x.id)).toEqual(['playctx:album:a1', 'shufflectx:album:a1']);
    expect(r.slice(1).map((x) => x.id)).toEqual(['track:album:a1:t0', 'track:album:a1:t1', 'track:album:a1:t2']);
  });

  it('Artist template has top songs and album rows that open lazily', () => {
    const page: ArtistPage = { artist: { kind: 'artist', id: 'ar', name: 'Ar', artwork: art }, topSongs: tracks(2), albums: [album('a1')], singles: [], related: [], shelves: [] };
    const tpl = buildArtist(page);
    expect(tpl.sections!.map((s) => s.header)).toEqual([undefined, 'Top songs', 'Albums']);
    expect(rows(tpl).find((r) => r.id === 'open:album:a1').loadTemplate).toBe(true);
  });

  it('offline detail fallback has a retry row', () => {
    expect(rows(buildOffline('album:x', 'Album'))[0].id).toBe('retry:album:x');
  });
});

describe('one look on every screen', () => {
  const named = [{ id: 'n1', name: 'N', artwork: art }];
  const artistPage: ArtistPage = { artist: { kind: 'artist', id: 'ar', name: 'Ar', artwork: art }, topSongs: tracks(2), albums: [album('a1')], singles: [], related: [], shelves: [] };
  const screens = {
    home: buildHome({ sections: home, resume: t('r'), recentSearches: ['q'] }),
    shelf: buildShelf('jump', 'Jump back in', [...home[1].items, mix, radio], 'home:jump'),
    library: buildLibrary({ liked: tracks(1), recentAlbums: named, recentArtists: named, playlists: named, recents: 2 }),
    albums: buildLibraryAlbums(named),
    artists: buildLibraryArtists(named),
    playlists: buildLibraryPlaylists([{ ...named[0], subtitle: '1 song' }]),
    recents: buildRecents(tracks(3)),
    downloads: buildDownloads({ tracks: tracks(2), auto: tracks(1), total: 2, groups: [{ kind: 'playlist', id: 'g', name: 'G', count: 1, artwork: art }, { kind: 'liked', id: 'liked', name: 'Liked Songs', count: 1, artwork: [] }] }),
    autoSaved: buildAutoSaved(tracks(2)),
    album: buildAlbum({ album: album('a1'), tracks: tracks(3) }),
    playlist: buildPlaylist('p', 'P', tracks(3)),
    liked: buildLiked(tracks(1)),
    artist: buildArtist(artistPage),
    results: buildSearchResults('q', tracks(2)),
    noResults: buildSearchResults('q', []),
    search: buildSearch(['q']),
    searchFailed: buildSearchFailed('q'),
    noKeyboard: buildNoKeyboard(['q'], true, true),
    offline: buildOffline('album:x', 'Album'),
  };
  const all = Object.entries(screens).flatMap(([name, tpl]) => rows(tpl).map((r) => ({ name, r })));
  const cards = all.filter(({ r }) => r.type === 'imageRow');
  const list = all.filter(({ r }) => r.type !== 'imageRow');

  it('has one kind of card, with a title, a second line and an image', () => {
    expect(new Set(cards.map(({ r }) => r.style))).toEqual(new Set(['condensed']));
    for (const { name, r } of cards) for (const e of r.elements) expect([name, e.id, !!e.title, !!e.subtitle, !!e.image]).toEqual([name, e.id, true, true, true]);
  });
  it('shows an arrow on what opens a screen, and only there', () => {
    for (const { r } of list) expect([r.id, r.accessory]).toEqual([r.id, r.loadTemplate || r.id === 'find' ? 'disclosure' : 'none']);
    const ends = cards.flatMap(({ r }) => r.elements).filter((e: any) => e.accessorySymbol);
    for (const e of ends) expect([e.id, e.accessorySymbol === 'chevron.right']).toEqual([e.id, !!e.loadTemplate]);
  });
  it('gives every row an image and every song row the same parts', () => {
    for (const { name, r } of list) expect([name, r.id, !!r.image]).toEqual([name, r.id, true]);
    const songs = list.filter(({ r }) => r.id.startsWith('track:'));
    expect(new Set(songs.map(({ r }) => Object.keys(r).sort().join()))).toHaveProperty('size', 1);
    expect(new Set(songs.map(({ r }) => `${r.accessory} ${r.playingIndicator}`))).toEqual(new Set(['none trailing']));
  });
  it('gives every heading of cards a screen to open', () => {
    for (const { r } of cards.filter((c) => c.r.title)) {
      expect(parseOpenId(r.id)).toBeDefined();
      expect(parseRowId(r.id)).toEqual({ kind: 'open' });
    }
  });
  it('starts songs lists with the same Play and Shuffle cards', () => {
    for (const s of [screens.album, screens.playlist, screens.liked, screens.artist]) expect(rows(s)[0].elements.map((e: any) => [e.title, e.image])).toEqual([['Play', 'play.fill'], ['Shuffle', 'shuffle']]);
  });
  it('counts in words and explains every empty list', () => {
    expect([count(1), count(2), count(1, 'album')]).toEqual(['1 song', '2 songs', '1 album']);
    expect(rows(buildLibrary({ liked: tracks(1), recentAlbums: [], recentArtists: [] }))[0].subtitle).toBe('1 song');
    const empties = [buildLibraryAlbums([]), buildLibraryArtists([]), buildLibraryPlaylists([]), buildRecents([]), buildDownloads(), buildLiked([]), buildPlaylist('p', 'P', []), buildLibrary({ liked: [], recentAlbums: [], recentArtists: [] })];
    for (const e of empties) expect([e.title, rows(e).length, !!e.emptyTitle, !!e.emptySubtitle]).toEqual([e.title, 0, true, true]);
  });
});

describe('row id protocol', () => {
  it('parses ids, including contexts with colons', () => {
    expect(parseRowId('track:album:MPREb_x:abc-_123')).toEqual({ kind: 'track', ctx: 'album:MPREb_x', videoId: 'abc-_123' });
    expect(parseRowId('playctx:playlist:PL1')).toEqual({ kind: 'playctx', ctx: 'playlist:PL1', shuffle: false });
    expect(parseRowId('shufflectx:liked')).toEqual({ kind: 'playctx', ctx: 'liked', shuffle: true });
    expect(parseRowId('retry:home')).toEqual({ kind: 'retry', target: 'home' });
    expect(parseRowId('resume')).toEqual({ kind: 'resume' });
    expect(parseRowId('zzz')).toEqual({ kind: 'unknown' });
    expect(parseOpenId('open:album:MPREb_x')).toEqual({ what: 'album', id: 'MPREb_x' });
    expect(parseOpenId('home')).toBeUndefined();
  });
});
