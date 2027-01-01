import type {
  CarPlayCondensedElement,
  CarPlayListItem,
  CarPlayListSection,
  CarPlayListTemplate,
  CarPlayRoot,
} from 'react-native-nitro-player';

import { pickArtwork } from '../youtube/mappers/common';
import type { AlbumPage, Artist, ArtistPage, MusicItem, Shelf, Track } from '../youtube/models';
import { MAX_FIRST_CARDS, SECTION_CARDS, type HomeItem, type HomeLink, type HomeSection } from './home';

/**
 * Pure data -> CarPlay template builders. No React, no native calls, so they are unit-tested with fixtures and
 * run unchanged on a CarPlay-only launch.
 *
 * Row ids are a tiny protocol handled in `index.ts`:
 *   track:<ctx>:<videoId>   play the context `ctx` starting at that track
 *   playctx:<ctx>           play the context from the start      shufflectx:<ctx>   same, shuffled
 *   open:<album|artist|playlist|shelf|...>:<id>   (loadTemplate rows, and the headings of card rows)
 *   resume / find (the keyboard) / retry:<tab>
 *
 * One look on every screen (CarPlay picks fonts and spacing per element, so the same thing must be the same element):
 *   - something that starts at once is a card (`cardRow`); a list of songs or collections is made of rows
 *     (`trackItem`, `collectionRow`), and a row that opens a screen has an arrow;
 *   - every image is a square: covers are cut and symbols are put on a tile natively (nitro-player patch);
 *   - counts go through `count`, short messages through `note`, empty lists through `emptyTitle` + `emptySubtitle`.
 * `ctx` is e.g. `recents`, `home:quick`, `home:feed-3`, `album:<id>`, `playlist:<id>`, `artist:<id>`, `mix:<id>`, `liked`.
 */

/**
 * A list with the cover, its name and the Play and Shuffle buttons at the top, on a background CarPlay makes from the cover
 * (nitro-player patch). Used from iOS 26.4 and when the cover loads in time; else the list stays as it is, with `cards`.
 */
export type CarList = CarPlayListTemplate & {
  detailsHeader?: { image: string; title: string; subtitle?: string; buttons: { id: string; title: string; image: string }[]; /** How many of the first sections it takes the place of. */ replaces: number };
};

/** Rows in one list; CarPlay cuts longer ones. */
export const MAX_ROWS = 100;

const art = (a: MusicItem['artwork'] | Track['artwork']): string => pickArtwork(a, 300) ?? 'music.note';
const artistLine = (t: Track) => t.artists.map((a) => a.name).join(', ');

export const ROOT_TEXTS: NonNullable<CarPlayRoot['texts']> = {
  loading: 'Loading…',
  loadFailed: "Couldn't load",
  retry: 'Tap to try again',
  emptyQueue: 'Nothing queued',
  emptyPlaylist: 'No songs yet',
};

/**
 * Tabs are lazy: they show instantly and `CarPlayHelper.setTemplateLoader` fills them from cache. An audio app gets four.
 * With `search` (the car can show the keyboard) Search takes the place of Recents, which Home's Recently played opens.
 * From iOS 26 the car draws a tab's title or its icon, never both: with `icons` the tabs have no title, so all four icons show.
 */
export function buildRoot(search: boolean, icons = true): CarPlayRoot {
  const lazy = { lazy: true, loadingTitle: 'Loading…', errorTitle: "Couldn't load", errorSubtitle: 'Tap to try again' } as const;
  const tab = (id: string, title: string, image: string) => ({ type: 'list', id, title, tab: icons ? { image } : { title, image }, ...lazy }) as const;
  return {
    templates: [
      tab('home', 'Home', 'house.fill'),
      ...(search ? [tab('search', 'Search', 'keyboard')] : []),
      tab('library', 'Library', 'books.vertical.fill'),
      tab('downloads', 'Downloads', 'arrow.down.circle.fill'),
      ...(search ? [] : [tab('recents', 'Recents', 'clock.fill')]),
    ],
    nowPlaying: { upNext: true, upNextTitle: 'Up Next', albumArtist: false },
    texts: ROOT_TEXTS,
    placeholders: { artwork: 'music.note', playlist: 'music.note.list' },
  };
}

// ---- elements ----

const trackItem = (t: Track, ctx: string): CarPlayListItem => ({
  id: `track:${ctx}:${t.id}`,
  title: t.title,
  subtitle: artistLine(t),
  image: art(t.artwork),
  trackId: t.id,
  explicit: t.explicit,
  accessory: 'none',
  playingIndicator: 'trailing',
});

type Named = { id: string; name: string; artwork: Track['artwork']; subtitle?: string };
type CollectionKind = 'album' | 'artist' | 'playlist';
const KIND = { album: 'Album', artist: 'Artist', playlist: 'Playlist' } as const;

/** `1 song`, `12 songs`. */
export const count = (n: number, what = 'song') => `${n} ${what}${n === 1 ? '' : 's'}`;

const joined = (...parts: (string | undefined)[]) => parts.filter(Boolean).join(' · ');

/** A row that opens a screen: collections and the Library sections. */
const openRow = (id: string, title: string, subtitle: string, image: string): CarPlayListItem => ({ id: `open:${id}`, title, subtitle, image, loadTemplate: true, accessory: 'disclosure' });

/** An album, artist or playlist in a list. The second line starts with what it is, as on the phone. */
const collectionRow = (kind: CollectionKind, c: Named, id = `${kind}:${c.id}`): CarPlayListItem => openRow(id, c.name, joined(KIND[kind], c.subtitle), art(c.artwork));

/** The second line of a collection, without its kind. */
const detail = (item: Exclude<MusicItem, Track>): string | undefined =>
  item.kind === 'album' ? item.artists.map((a) => a.name).join(', ') || item.year : item.kind === 'artist' ? item.subtitle : item.author ?? item.subtitle;

/** The card for anything on Home. The symbol at its end tells what a tap does: play now, or open. */
function card(item: HomeItem, ctx: string): CarPlayCondensedElement {
  if (item.kind === 'link') return { id: `playctx:${item.ctx}`, image: item.image, title: item.title, subtitle: item.subtitle, accessorySymbol: 'play.fill' };
  if (item.kind === 'track') return { id: `track:${ctx}:${item.id}`, image: art(item.artwork), title: item.title, subtitle: artistLine(item), accessorySymbol: 'play.fill' };
  const base = { image: art(item.artwork), title: item.kind === 'artist' ? item.name : item.title, subtitle: detail(item) || KIND[item.kind] };
  if (item.kind === 'playlist') return { ...base, id: `playctx:playlist:${item.id}`, accessorySymbol: 'play.fill' };
  return { ...base, id: `open:${item.kind}:${item.id}`, loadTemplate: true, accessorySymbol: 'chevron.right' };
}

/** Cards, two to a line. With a heading, `id` is the screen that the heading opens (`open:...`). */
const cardRow = (id: string, elements: CarPlayCondensedElement[], title?: string): CarPlayListSection => ({
  items: [{ type: 'imageRow', id, style: 'condensed', multipleLines: true, title, elements }],
});

type Action = { id: string; title: string; subtitle: string; image: string; /** It opens a screen instead of starting music. */ loadTemplate?: true; accessorySymbol?: string };

/** Buttons such as Play and Shuffle: cards; ordinary rows before iOS 26, where cards draw only their images. */
const actionSection = (id: string, actions: Action[], cards: boolean): CarPlayListSection =>
  cards ? cardRow(id, actions) : { items: actions.map(({ accessorySymbol: _, ...a }) => ({ ...a, accessory: a.loadTemplate ? ('disclosure' as const) : ('none' as const) })) };

/** A message in place of, or above, the content. */
const note = (id: string, title: string, subtitle?: string): CarPlayListItem => ({ id, title, subtitle, accessory: 'none', image: id.startsWith('retry:') ? 'arrow.clockwise' : 'info.circle' });

/** Opens the results of a search made before. */
const searchRow = (q: string): CarPlayListItem => ({ id: `open:search:${q}`, title: q, loadTemplate: true, accessory: 'disclosure', image: 'clock' });

const recentSearchSection = (recent: string[] = []): CarPlayListSection[] => {
  const items = recent.filter((q) => q.trim()).slice(0, MAX_RECENT_SEARCHES).map(searchRow);
  return items.length ? [{ header: 'Recent searches', items }] : [];
};

// ---- Home ----

export type HomeData = {
  /** In order, from `homeSections`. */
  sections: HomeSection[];
  /** The saved song while nothing is loaded: the only time Home offers Resume. */
  resume?: Track;
  /** True when the fetch failed and there is no cached feed. */
  offline?: boolean;
  /** Newest first. Left out when the car has the Search tab. */
  recentSearches?: string[];
};

export const SIRI_TIP = 'Say \u201CHey Siri, play \u2026 on Sangeet\u201D';

export const MAX_RECENT_SEARCHES = 6;

const isQuickPicks = (s: Shelf) => /quick picks/i.test(s.title);

/** The Quick picks shelf (tracks only) and its context key. Shared with Siri and the warm-up. */
export function quickPicks(shelves: Shelf[] | undefined): { tracks: Track[]; ctx: string } | undefined {
  if (!shelves) return;
  const i = shelves.findIndex((s) => isQuickPicks(s) && s.items.some((x) => x.kind === 'track'));
  const j = i >= 0 ? i : shelves.findIndex((s) => s.items.filter((x) => x.kind === 'track').length >= 3);
  if (j < 0) return;
  return { tracks: shelves[j].items.filter((x): x is Track => x.kind === 'track'), ctx: `home:${j}` };
}

/**
 * Home's first screen in points: where the first card starts under the tabs and a heading, one line of cards, the space
 * between two, and what stays free at the bottom. `MEASURED` comes from a car with a 240 point high screen and is used for
 * that size only; the other one is a careful estimate for every other screen.
 */
const MEASURED = { top: 57, heading: 32, line: 39, gap: 5, bottom: 6 };
const ESTIMATE = { top: 48, heading: 32, line: 41, gap: 9, bottom: 10 };
const CARDS_PER_LINE = 2;

/** How many cards under the first heading fill the screen without a cut line; two lines at least, and when the size is unknown. */
export function homeCardCount(screen?: { height: number; textScale: number; maxCards: number } | null): number {
  if (!screen || !(screen.height > 0)) return SECTION_CARDS;
  const text = Math.max(1, screen.textScale || 1);
  const m = screen.height === 240 && text <= 1.1 ? MEASURED : ESTIMATE;
  const room = screen.height - m.top - m.heading * text - m.bottom;
  const lines = Math.floor((room + m.gap) / (m.line * text + m.gap));
  const most = Math.floor(Math.min(screen.maxCards, MAX_FIRST_CARDS) / CARDS_PER_LINE);
  return Math.max(SECTION_CARDS, CARDS_PER_LINE * Math.min(lines, most));
}

const resumeCard = (t: Track): CarPlayCondensedElement => ({ ...card(t, ''), id: 'resume', subtitle: joined('Resume', artistLine(t)) });

/** The phone's sections as cards. Resume is the first card of all. */
export function buildHome(d: HomeData): CarPlayListTemplate {
  const resume = d.resume ? [resumeCard(d.resume)] : [];
  const quickFirst = d.sections[0]?.id === 'quick';
  const sections: CarPlayListSection[] = [
    ...(resume.length && !quickFirst ? [cardRow('open:recents:all', resume, 'Recently played')] : []),
    ...d.sections.map((s, i) => cardRow(`open:shelf:${s.id}`, [...(i === 0 && quickFirst ? resume : []), ...s.cards.map((x) => card(x, `home:${s.id}`))], s.title)),
    // Only without the Search tab, which lists them otherwise.
    ...recentSearchSection(d.recentSearches),
  ];

  if (!sections.length) {
    sections.push({
      items: [
        d.offline
          ? note('retry:home', "You're offline", 'Tap to try again')
          : note('retry:home', 'Nothing here yet', 'Play a song on your phone first'),
      ],
    });
  }
  return { type: 'list', id: 'home', title: 'Home', sections };
}

/** A mix, Liked Songs or a download in a list: opens its songs, or plays when it has no screen. */
const linkRow = (l: HomeLink): CarPlayListItem =>
  l.open ? openRow(l.open, l.title, l.subtitle, l.image) : { id: `playctx:${l.ctx}`, title: l.title, subtitle: l.subtitle, image: l.image, accessory: 'none' };

/** Everything in one section of Home, opened from its heading. */
export function buildShelf(id: string, title: string, items: HomeItem[], ctx: string): CarPlayListTemplate {
  return {
    type: 'list',
    id: `shelf:${id}`,
    title,
    sections: [
      {
        items: items.slice(0, MAX_ROWS).map((x) =>
          x.kind === 'link'
            ? linkRow(x)
            : x.kind === 'track'
              ? trackItem(x, ctx)
              : collectionRow(x.kind, { id: x.id, name: x.kind === 'artist' ? x.name : x.title, artwork: x.artwork, subtitle: x.kind === 'artist' ? undefined : detail(x) }),
        ),
      },
    ],
    ...EMPTY.songs,
  };
}

// ---- Library ----

const EMPTY = {
  songs: { emptyTitle: 'No songs yet', emptySubtitle: 'Songs you add on your phone show up here' },
  albums: { emptyTitle: 'No albums yet', emptySubtitle: 'Albums you play or save show up here' },
  artists: { emptyTitle: 'No artists yet', emptySubtitle: 'Artists you play or save show up here' },
  playlists: { emptyTitle: 'No playlists yet', emptySubtitle: 'Playlists you save show up here' },
  recents: { emptyTitle: 'Nothing played yet', emptySubtitle: 'Songs you play show up here' },
  downloads: { emptyTitle: 'No downloads yet', emptySubtitle: 'Songs you download show up here' },
  library: { emptyTitle: 'Your library is empty', emptySubtitle: 'Songs you like and playlists you save show up here' },
};

export type LibraryData = { liked: Track[]; recentAlbums: Named[]; recentArtists: Named[]; playlists?: Named[]; /** Songs played before, when no tab shows them. */ recents?: number };

/** The user's own music only; suggestions are on Home. Only rows that hold something; with nothing at all the list says so. */
export function buildLibrary(d: LibraryData): CarPlayListTemplate {
  const rows = [
    ...(d.liked.length ? [openRow('liked:all', 'Liked Songs', count(d.liked.length), 'heart.fill')] : []),
    ...(d.recentAlbums.length ? [openRow('library:albums', 'Albums', count(d.recentAlbums.length, 'album'), 'square.stack.fill')] : []),
    ...(d.recentArtists.length ? [openRow('library:artists', 'Artists', count(d.recentArtists.length, 'artist'), 'music.mic')] : []),
    ...(d.playlists?.length ? [openRow('library:playlists', 'Playlists', count(d.playlists.length, 'playlist'), 'music.note.list')] : []),
    ...(d.recents ? [openRow('recents:all', 'Recently played', count(d.recents), 'clock.fill')] : []),
  ];
  return { type: 'list', id: 'library', title: 'Library', sections: [{ items: rows }], ...EMPTY.library };
}

const collectionList = (kind: CollectionKind, title: string, list: Named[], empty: { emptyTitle: string; emptySubtitle: string }): CarPlayListTemplate => ({
  type: 'list',
  id: `library-${kind}s`,
  title,
  sections: [{ items: list.slice(0, MAX_ROWS).map((c) => collectionRow(kind, c)) }],
  ...empty,
});

export const buildLibraryAlbums = (albums: Named[]) => collectionList('album', 'Albums', albums, EMPTY.albums);
export const buildLibraryPlaylists = (playlists: Named[]) => collectionList('playlist', 'Playlists', playlists, EMPTY.playlists);
export const buildLibraryArtists = (artists: Named[]) => collectionList('artist', 'Artists', artists, EMPTY.artists);

// ---- Recents / Downloads ----

export function buildRecents(tracks: Track[]): CarPlayListTemplate {
  return {
    type: 'list',
    id: 'recents',
    title: 'Recents',
    sections: [{ items: tracks.slice(0, MAX_ROWS).map((t) => trackItem(t, 'recents')) }],
    ...EMPTY.recents,
  };
}

export type DownloadsData = {
  /** Downloaded songs and songs from this iPhone. */
  tracks: Track[];
  /** Songs saved automatically. */
  auto: Track[];
  /** Every song above once. */
  total: number;
  groups: { kind: string; id: string; name: string; count: number; artwork: Track['artwork'] }[];
};

const MAX_GROUPS = 20;

/** What a download is called, in front of its number of songs. */
const groupRow = (g: DownloadsData['groups'][number]): CarPlayListItem => {
  const id = `dgroup:${g.kind}:${g.id}`;
  if (g.kind === 'liked') return openRow(id, g.name, count(g.count), 'heart.fill');
  if (g.kind === 'mix') return openRow(id, g.name, joined('Mix', count(g.count)), art(g.artwork));
  return collectionRow(g.kind === 'album' ? 'album' : 'playlist', { ...g, subtitle: count(g.count) }, id);
};

/**
 * Two cards (everything shuffled, and the automatic songs), then what was downloaded together, the downloaded songs and the
 * automatic ones. With more songs than `rows`, the automatic ones keep at least a third of the room.
 */
export function buildDownloads(d?: DownloadsData, cards = true, rows = MAX_ROWS): CarPlayListTemplate {
  const list = { type: 'list', id: 'downloads', title: 'Downloads', ...EMPTY.downloads } as const;
  if (!d || !(d.tracks.length || d.auto.length)) return { ...list, sections: [{ items: [] }] };
  const actions: Action[] = [
    { id: 'shufflectx:offline', title: 'Shuffle all', subtitle: count(d.total), image: 'shuffle' },
    ...(d.auto.length ? [{ id: 'open:autosaved:all', title: 'Saved automatically', subtitle: count(d.auto.length), image: 'clock.arrow.circlepath', loadTemplate: true as const, accessorySymbol: 'chevron.right' }] : []),
  ];
  const limit = Math.min(rows, MAX_ROWS);
  const groups = d.groups.slice(0, Math.min(MAX_GROUPS, Math.floor(limit / 3))).map(groupRow);
  const room = Math.max(0, limit - groups.length - (cards ? 1 : actions.length));
  const songs = d.tracks.slice(0, room - Math.min(d.auto.length, Math.floor(room / 3)));
  const auto = d.auto.slice(0, room - songs.length);
  return {
    ...list,
    sections: [
      actionSection('top', actions, cards),
      ...(groups.length ? [{ header: 'Albums and playlists', items: groups }] : []),
      ...(songs.length ? [{ header: 'Downloaded songs', items: songs.map((t) => trackItem(t, 'downloads')) }] : []),
      ...(auto.length ? [{ header: 'Saved automatically', items: auto.map((t) => trackItem(t, 'autosaved')) }] : []),
    ],
  };
}

// ---- Lazy detail templates ----

const playButtons = (ctx: string) => [
  { id: `playctx:${ctx}`, title: 'Play', image: 'play.fill' },
  { id: `shufflectx:${ctx}`, title: 'Shuffle', image: 'shuffle' },
];

const playActions = (ctx: string, songs: number, cards: boolean) => actionSection('top', playButtons(ctx).map((b) => ({ ...b, subtitle: count(songs) })), cards);

/** The cover for the top of a screen, and the line under its name. */
type Top = { artwork?: Track['artwork']; subtitle: string };

/** `top` in place of the Play and Shuffle cards, when there is a cover. */
const headed = (list: CarPlayListTemplate, ctx: string, songs: number, top?: Top): CarList => {
  const image = pickArtwork(top?.artwork ?? [], 400);
  return songs && top && image ? { ...list, detailsHeader: { image, title: list.title, subtitle: top.subtitle, buttons: playButtons(ctx), replaces: 1 } } : list;
};

const trackList = (id: string, title: string, ctx: string, tracks: Track[], cards = true, top?: Top): CarList =>
  headed(
    {
      type: 'list',
      id,
      title,
      sections: tracks.length ? [playActions(ctx, tracks.length, cards), { items: tracks.slice(0, MAX_ROWS - 2).map((t) => trackItem(t, ctx)) }] : [{ items: [] }],
      ...EMPTY.songs,
    },
    ctx,
    tracks.length,
    top,
  );

export const buildAlbum = (p: AlbumPage, cards?: boolean) =>
  trackList(`album:${p.album.id}`, p.album.title, `album:${p.album.id}`, p.tracks, cards, { artwork: p.album.artwork, subtitle: joined(detail(p.album), count(p.tracks.length)) });

type PlaylistLook = { /** Where its songs come from when played. */ ctx?: string; artwork?: Track['artwork']; /** What it is, in front of the number of songs. */ what?: string };

export const buildPlaylist = (id: string, title: string, tracks: Track[], cards?: boolean, { ctx = `playlist:${id}`, artwork, what = KIND.playlist }: PlaylistLook = {}) =>
  trackList(`playlist:${id}`, title, ctx, tracks, cards, { artwork, subtitle: joined(what, count(tracks.length)) });

/** No cover of its own, so no coloured top. */
export const buildLiked = (tracks: Track[], cards?: boolean) => trackList('liked', 'Liked Songs', 'liked', tracks, cards);

export const buildAutoSaved = (tracks: Track[], cards?: boolean) => trackList('autosaved', 'Saved automatically', 'autosaved', tracks, cards);

/** `picture` is the one the phone shows for the artist. */
export function buildArtist(p: ArtistPage, cards = true, picture = p.artist.artwork): CarList {
  const ctx = `artist:${p.artist.id}`;
  const albums = [...p.albums, ...p.singles].slice(0, 20).map((a) => {
    const row = collectionRow('album', { id: a.id, name: a.title, artwork: a.artwork });
    return { ...row, subtitle: joined(a.releaseType || KIND.album, a.year) };
  });
  return headed(
    {
      type: 'list',
      id: ctx,
      title: p.artist.name,
      sections: [
        ...(p.topSongs.length ? [playActions(ctx, p.topSongs.length, cards), { header: 'Top songs', items: p.topSongs.slice(0, 10).map((t) => trackItem(t, ctx)) }] : []),
        ...(albums.length ? [{ header: 'Albums', items: albums }] : []),
      ],
      ...EMPTY.songs,
    },
    ctx,
    p.topSongs.length,
    { artwork: picture, subtitle: KIND.artist },
  );
}

// ---- Search ----

/** Where `buildRoot` puts the Search tab. */
export const SEARCH_TAB = 1;

/**
 * The Search tab. A tab must be a list or grid, so a card at its top opens the keyboard. With `button` a button above the
 * list does (a fallback, see `addSearchButton`), and the card is left out.
 */
export const buildSearch = (recent: string[], cards = true, button = false): CarPlayListTemplate => {
  const searches = recentSearchSection(recent);
  const card = actionSection('find', [{ id: 'find', title: 'Search', subtitle: 'Type a song or artist', image: 'keyboard' }], cards);
  const empty = { items: [note('info', 'No recent searches', 'Songs you search for show up here')] };
  return { type: 'list', id: 'search', title: 'Search', sections: button ? (searches.length ? searches : [empty]) : [card, ...searches] };
};

/** Full list for the keyboard's Search key and for a recent search. */
export const buildSearchResults = (query: string, tracks: Track[], offline = false): CarPlayListTemplate => ({
  type: 'list',
  id: `search:${query}`,
  title: query,
  sections: [
    {
      items: tracks.length
        ? tracks.slice(0, MAX_ROWS).map((t) => trackItem(t, `search:${query}`))
        : [note('info', 'No songs found', offline ? "You're offline, so only saved songs were searched" : 'Try other words')],
    },
  ],
});

/** A recent search that got no answer. Its row is still there to try again. */
export const buildSearchFailed = (query: string): CarPlayListTemplate => ({
  type: 'list',
  id: `search:${query}`,
  title: query,
  sections: [{ items: [note('info', "Couldn't search", 'Go back and try again')] }],
});

/** Shown instead of the search keyboard when it cannot be used (`driving`: the car hides it for now). */
export const buildNoKeyboard = (recent: string[], driving: boolean, siri = false): CarPlayListTemplate => ({
  type: 'list',
  id: 'no-keyboard',
  title: 'Search',
  sections: [
    { items: [note('info', driving ? 'Keyboard is off while driving' : 'Keyboard not available here', siri ? SIRI_TIP : undefined)] },
    ...recentSearchSection(recent),
  ],
});

/** Fallback detail screen when a lazy fetch fails and nothing is cached. */
export const buildOffline = (id: string, title: string): CarPlayListTemplate => ({
  type: 'list',
  id,
  title,
  sections: [{ items: [note(`retry:${id}`, "You're offline", 'Tap to try again')] }],
});

// ---- id parsing ----

export type RowAction =
  | { kind: 'track'; ctx: string; videoId: string }
  | { kind: 'playctx'; ctx: string; shuffle: boolean }
  | { kind: 'resume' }
  | { kind: 'find' }
  | { kind: 'open' }
  | { kind: 'info' }
  | { kind: 'retry'; target: string }
  | { kind: 'unknown' };

export function parseRowId(id: string): RowAction {
  if (id === 'resume') return { kind: 'resume' };
  if (id === 'find') return { kind: 'find' };
  if (id.startsWith('open:')) return { kind: 'open' };
  if (id === 'info') return { kind: 'info' };
  if (id.startsWith('retry:')) return { kind: 'retry', target: id.slice(6) };
  if (id.startsWith('playctx:')) return { kind: 'playctx', ctx: id.slice(8), shuffle: false };
  if (id.startsWith('shufflectx:')) return { kind: 'playctx', ctx: id.slice(11), shuffle: true };
  if (id.startsWith('track:')) {
    const rest = id.slice(6);
    const cut = rest.lastIndexOf(':');
    if (cut > 0) return { kind: 'track', ctx: rest.slice(0, cut), videoId: rest.slice(cut + 1) };
  }
  return { kind: 'unknown' };
}

/** `open:<what>:<id>` loader ids. */
export function parseOpenId(id: string): { what: string; id: string } | undefined {
  const m = /^open:([a-z]+):(.+)$/.exec(id);
  return m ? { what: m[1], id: m[2] } : undefined;
}

export type { Artist };
