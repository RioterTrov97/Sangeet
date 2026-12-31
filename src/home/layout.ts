import type { Album, MusicItem, Playlist, Shelf, Track } from '../youtube/models';

/** Pure helpers behind the Home layout: quick-pick mixing, shelf merging and cross-shelf de-duplication. */

export const itemKey = (i: MusicItem): string => `${i.kind}-${i.id}`;

/** First occurrence wins; items without artwork are skipped when `needArt`. */
export function uniqueItems<T extends MusicItem>(items: T[], needArt = false): T[] {
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = itemKey(i);
    if (seen.has(k) || (needArt && !i.artwork.length)) return false;
    seen.add(k);
    return true;
  });
}

export const isQuickPicksTitle = (title: string) => /quick picks/i.test(title);

/** Items of the YT Music "Quick picks" shelf, if the feed has one. */
export function ytQuickPicks(feed: Shelf[] | undefined): MusicItem[] {
  return feed?.find((s) => isQuickPicksTitle(s.title) && s.items.length)?.items ?? [];
}

export type QuickInput = {
  /** YT Music "Quick picks" shelf items. */
  yt: MusicItem[];
  /** Fallback when the feed has no Quick picks (trending songs / videos). */
  trending: MusicItem[];
  personalised: boolean;
  recent: Track[];
  top: Track[];
  followed: MusicItem[];
  /** Keys to steer away from (e.g. the Top songs rows) when enough other items exist. */
  avoid?: Set<string>;
  /** Signed in: the account's own YT Quick picks lead (all of them, up to 20); local recent only fills gaps. */
  signedIn?: boolean;
  max?: number;
};

/** 6-8 quick-pick tiles. Default: YT Quick picks (else trending). Personalised: interleave recent / top / followed / YT, deduped. */
export function mixQuickPicks({ yt, trending, personalised, recent, top, followed, avoid, signedIn, max }: QuickInput): MusicItem[] {
  if (signedIn && yt.length) return uniqueItems([...yt, ...recent], true).slice(0, max ?? 20);
  max ??= 8;
  const base = yt.length ? yt : trending;
  const lists: MusicItem[][] = personalised ? [recent.slice(0, 6), top, followed, base] : [base, trending];
  const pool: MusicItem[] = [];
  for (let i = 0; pool.length < 200 && lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) pool.push(l[i]);
  const all = uniqueItems(pool, true);
  const fresh = avoid?.size ? all.filter((i) => !avoid.has(itemKey(i))) : all;
  const picks = fresh.length >= Math.min(6, max) ? fresh : [...fresh, ...all.filter((i) => !fresh.includes(i))];
  return picks.slice(0, max);
}

const yearOf = (a: Album) => Number(a.year) || 0;

/** Albums + singles as one list, newest year first (alternating kinds on ties), capped. */
export function mergeReleases(albums: Album[], singles: Album[], max = 10): Album[] {
  const mixed: Album[] = [];
  for (let i = 0; i < Math.max(albums.length, singles.length); i++) {
    if (albums[i]) mixed.push(albums[i]);
    if (singles[i]) mixed.push(singles[i]);
  }
  return uniqueItems(mixed)
    .map((a, i) => ({ a, i }))
    .sort((x, y) => yearOf(y.a) - yearOf(x.a) || x.i - y.i)
    .slice(0, max)
    .map((x) => x.a);
}

/**
 * Removes items already claimed (`seen`) from a shelf, then claims what remains. If fewer than `min` would be left the
 * shelf keeps its original items instead ("where avoidable"). Returns [] for an empty shelf.
 */
export function dedupeInto<T extends MusicItem>(items: T[], seen: Set<string>, { min = 3, max = 10 }: { min?: number; max?: number } = {}): T[] {
  const own = uniqueItems(items);
  const filtered = own.filter((i) => !seen.has(itemKey(i)));
  const out = (filtered.length >= Math.min(min, own.length) ? filtered : own).slice(0, max);
  for (const i of out) seen.add(itemKey(i));
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const OWN_TITLES = [/quick picks/, /^(top|trending) (songs|music|videos)/, /^new (releases|singles|albums)/, /^(trending|popular)\b/, /^recently played/, /^your (top )?artists/, /^mixes? for you/, /^top (playlists|charts)/];

/** YT feed shelves worth showing: non-empty, not duplicating one of ours (Quick picks / Trending / ...), items already seen dropped. */
export function filterFeed(feed: Shelf[], seen: Set<string>, ownTitles: string[] = []): Shelf[] {
  const own = new Set(ownTitles.map(norm));
  const titles = new Set<string>();
  const out: Shelf[] = [];
  for (const s of feed) {
    const t = norm(s.title);
    if (!s.items.length || own.has(t) || titles.has(t) || OWN_TITLES.some((re) => re.test(t))) continue;
    titles.add(t);
    const items = dedupeInto(s.items, seen, { min: 3 });
    if (items.length) out.push({ title: s.title, items });
  }
  return out;
}

/** For you rows, and the ones Discover shares with it. */
export type HomeRowId = 'quick' | 'hero' | 'pick' | 'jump' | 'pinned' | 'made' | 'because' | 'followedNew' | 'offline' | 'artists' | 'feed' | 'signin' | 'topSongs' | 'spotlight' | 'singles' | 'genres' | 'newReleases' | 'videos' | 'popularArtists' | 'charts';

/** What the signed-in feed holds: YouTube's own shelves in its order, minus the rows Home merges into its own sections. */
export type AccountFeed = { shelves: Shelf[]; /** Listen again / Recently played items, for Jump back in. */ listenAgain: MusicItem[]; /** Playlists of the mix shelves (without the Supermix), for Made for you. */ mixes: Playlist[] };

/**
 * Splits the signed-in feed. Quick picks, empty shelves and repeated titles are dropped; Listen again and the mix shelves
 * are handed over separately so nothing shows twice. A mix shelf that also holds other things stays a shelf.
 */
export function accountFeed(feed: Shelf[]): AccountFeed {
  const titles = new Set<string>();
  const shelves: Shelf[] = [];
  const again: MusicItem[] = [];
  const mixes: Playlist[] = [];
  for (const s of feed) {
    const t = norm(s.title);
    if (!s.items.length || isQuickPicksTitle(s.title) || titles.has(t)) continue;
    titles.add(t);
    const items = uniqueItems(s.items);
    if (/listen again|recently played/i.test(s.title)) again.push(...items);
    else if (/\bmix(ed|es)?\b/i.test(s.title) && items.every((i) => i.kind === 'playlist')) mixes.push(...(items as Playlist[]));
    else shelves.push({ title: s.title, items });
  }
  const supermix = findSupermix(feed)?.id;
  return { shelves, listenAgain: uniqueItems(again), mixes: uniqueItems(mixes).filter((m) => m.id !== supermix) };
}

/** The playlist behind the "Your Supermix" button: a playlist titled Supermix, else the first playlist of a "Mixed for you" shelf. */
export function findSupermix(feed: Shelf[]): Playlist | undefined {
  const playlists = (s: Shelf) => s.items.filter((i): i is Playlist => i.kind === 'playlist');
  const direct = feed.flatMap(playlists).find((p) => /supermix/i.test(p.title));
  return direct ?? feed.filter((s) => /mix(ed)? for you/i.test(s.title)).flatMap(playlists)[0];
}

export type HomeOrderInput = { signedIn: boolean; /** Enough plays on this device. */ personalised: boolean; /** Follows at least one artist. */ followed: boolean };

/** For you, top to bottom. Songs always lead; a section with nothing to show hides itself. */
export function homeOrder({ signedIn, personalised, followed }: HomeOrderInput): HomeRowId[] {
  if (signedIn) return ['quick', 'hero', 'jump', 'pinned', 'made', 'followedNew', 'offline', 'artists', 'feed'];
  if (personalised) return ['quick', 'hero', 'jump', 'pinned', 'made', 'because', 'followedNew', 'offline', 'artists', 'feed'];
  return ['quick', ...(followed ? (['followedNew', 'artists'] as const) : (['pick'] as const)), 'jump', 'pinned', 'newReleases', 'charts', 'offline', 'signin'];
}

/** Discover, top to bottom: what is new and what is popular, each drawn its own way so it does not read like For you. */
export const DISCOVER_ORDER = ['spotlight', 'topSongs', 'genres', 'videos', 'popularArtists', 'singles', 'charts'] as const satisfies HomeRowId[];

const SPOTLIGHT = 6;
/** Splits the new releases: albums for the large cards (topped up with singles), everything else for the tiles below. */
export function splitReleases(albums: Album[], singles: Album[], maxRest = 8): { spotlight: Album[]; rest: Album[] } {
  const all = uniqueItems([...albums, ...singles], true);
  return { spotlight: all.slice(0, SPOTLIGHT), rest: all.slice(SPOTLIGHT, SPOTLIGHT + maxRest) };
}

/** Your Mixes that Home shows, in this order; the rest are behind See all. */
const HOME_MIXES = ['time-of-day', 'forgotten', 'timed', 'most-played'];
export const homeMixes = <T extends { id: string }>(mixes: T[]): T[] => HOME_MIXES.flatMap((id) => mixes.find((m) => m.id === id) ?? []);

export type QuickSongsInput = {
  /** YouTube's Quick picks items. */
  yt: MusicItem[];
  /** The region's top songs. */
  popular: MusicItem[];
  recent: Track[];
  /** Most-played songs, one per top artist. */
  top: Track[];
  /** Songs by artists picked on this phone (only fetched without an account). */
  followed: Track[];
  signedIn: boolean;
  personalised: boolean;
  max?: number;
};

/**
 * The songs that open For you. Signed in: YouTube's picks, topped up with what was played here. Without an account: an
 * interleave of recent, most played, followed artists and YouTube's picks once there is something to go on, else popular songs.
 */
export function quickSongs({ yt, popular, recent, top, followed, signedIn, personalised, max = 20 }: QuickSongsInput): { title: string; tracks: Track[] } {
  const songs = (l: MusicItem[]) => l.filter((i): i is Track => i.kind === 'track');
  const done = (title: string, l: Track[]) => ({ title, tracks: uniqueItems(l, true).slice(0, max) });
  const picks = songs(yt);
  if (signedIn && picks.length) return done('Quick picks', [...picks, ...recent]);
  if (!personalised && !followed.length) return done('Popular right now', [...songs(popular), ...picks]);
  const lists = [personalised ? recent.slice(0, 8) : [], personalised ? top : [], followed, picks.length ? picks : songs(popular)];
  const pool: Track[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length) pool.push(l[i]);
  return done('Quick picks', [...pool, ...songs(popular)]);
}
