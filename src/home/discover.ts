import type { Mood } from '../youtube/api';
import type { Artist, Playlist, Shelf, Track } from '../youtube/models';

/** Mood buttons in Home's top row, in this order (those the Moods & genres page has). The region's genre follows Focus. */
export const MOOD_TITLES = ['Chill', 'Workout', 'Party', 'Focus', 'Romance', 'Sleep', 'Energize', 'Feel good', 'Commute', 'Sad'] as const;
const REGION_AT = 4;

/** A genre tile that suits the device region, when the Moods & genres page has one (title regexes). */
const REGION_GENRE: Record<string, RegExp> = {
  IN: /bollywood|indian/i,
  PK: /bollywood|indian/i,
  BD: /bollywood|indian/i,
  KR: /k-?pop/i,
  JP: /j-?pop/i,
  CN: /mandopop|cantopop/i,
  TW: /mandopop|cantopop/i,
  HK: /mandopop|cantopop/i,
  MX: /latin/i,
  ES: /latin/i,
  AR: /latin/i,
  CO: /latin/i,
  CL: /latin/i,
  PE: /latin/i,
  SA: /arabic/i,
  AE: /arabic/i,
  EG: /arabic/i,
  NG: /african/i,
  GH: /african/i,
  ZA: /african/i,
  KE: /african/i,
};

/** The mood buttons for Home: `MOOD_TITLES` in order, with a genre that suits the region after the first few. */
export function moodChips(moods: Mood[], region?: string): Mood[] {
  const usable = moods.filter((m) => m.params);
  const find = (re: RegExp) => usable.find((m) => re.test(m.title));
  const picks: (Mood | undefined)[] = MOOD_TITLES.map((t) => usable.find((m) => m.title.toLowerCase() === t.toLowerCase()));
  picks.splice(REGION_AT, 0, region ? find(REGION_GENRE[region] ?? /^$/) : undefined);
  const seen = new Set<string>();
  return picks.filter((m): m is Mood => !!m && (seen.has(m.title) ? false : (seen.add(m.title), true)));
}

/** Fewest songs worth calling a mood's song list. */
const ENOUGH = 4;
const TRY_PLAYLISTS = 3;

/**
 * Songs for a mood page. The pages mostly hold playlists only, so the songs come from the page's first playlist; the next
 * ones are tried when it is empty or fails. Throws only when nothing at all could be loaded.
 */
export async function moodSongs(shelves: Shelf[], load: (playlistId: string) => Promise<Track[]>, max = 20): Promise<Track[]> {
  const items = shelves.flatMap((s) => s.items);
  const own = items.filter((i): i is Track => i.kind === 'track');
  if (own.length >= ENOUGH) return own.slice(0, max);
  let best = own;
  let error: unknown;
  for (const p of items.filter((i): i is Playlist => i.kind === 'playlist').slice(0, TRY_PLAYLISTS)) {
    try {
      const songs = await load(p.id);
      if (songs.length > best.length) best = songs;
      if (best.length >= ENOUGH) break;
    } catch (e) {
      error = e;
    }
  }
  if (!best.length && error) throw error;
  return best.slice(0, max);
}

const GENRES = ['Pop', 'Hip-hop', 'Dance & electronic', 'R&B & soul', 'Rock', 'Indie & alternative', 'K-Pop', 'Latin', 'Jazz', 'Classical'];

/** Genre tiles for Discover: the region's genre first, then the well-known ones the Moods & genres page has. */
export function genreTiles(moods: Mood[], region?: string, max = 6): Mood[] {
  const usable = moods.filter((m) => m.params);
  const own = region ? usable.find((m) => (REGION_GENRE[region] ?? /^$/).test(m.title)) : undefined;
  const picks = [own, ...GENRES.map((g) => usable.find((m) => m.title.toLowerCase() === g.toLowerCase()))];
  return [...new Set(picks.filter((m): m is Mood => !!m))].slice(0, max);
}

/** How a mood page is laid out. Tiles for quick taps, a list for settling in, pages for the rest. */
export type SongsStyle = 'tiles' | 'list' | 'pages';
export type MoodLook = { color?: string; line: string; songs: SongsStyle };

const LOOKS: Record<string, MoodLook> = {
  'chill': { color: '#1F6F78', line: 'Slow down for a while', songs: 'list' },
  'workout': { color: '#B3321B', line: 'Keep moving', songs: 'tiles' },
  'party': { color: '#8A2F74', line: 'Turn it up', songs: 'tiles' },
  'focus': { color: '#3B4BA8', line: 'Get into the zone', songs: 'list' },
  'romance': { color: '#A8324E', line: 'Love songs, old and new', songs: 'pages' },
  'sleep': { color: '#2F3A6E', line: 'Drift off', songs: 'list' },
  'energize': { color: '#A64B00', line: 'Wake up and go', songs: 'tiles' },
  'feel good': { color: '#7D5A00', line: 'For a good day', songs: 'pages' },
  'commute': { color: '#2E6B3A', line: 'For the way there and back', songs: 'tiles' },
  'sad': { color: '#44546A', line: 'Let it out', songs: 'pages' },
};
/** A mood's colour, line and layout. No colour for the ones without their own look (a region's genre): use the tile's. */
export const moodLook = (title: string): MoodLook => LOOKS[title.toLowerCase()] ?? { line: `The best of ${title}`, songs: 'pages' };

export type ShelfStyle = 'large' | 'grid' | 'row';
export type MoodBlock = { kind: 'hero' } | { kind: 'songs' } | { kind: 'artists' } | { kind: 'shelf'; shelf: Shelf; style: ShelfStyle };

/** A mood page, top to bottom. Songs always follow the play card; the playlists change shape and place with the mood. */
export function moodBlocks(style: SongsStyle, shelves: Shelf[]): MoodBlock[] {
  const lists = shelves.filter((s) => s.items.length && !s.items.every((i) => i.kind === 'track')); // songs of the page itself lead already
  const [first, second]: ShelfStyle[] = style === 'list' ? ['grid', 'large'] : ['large', 'grid'];
  const blocks = lists.map((shelf, i): MoodBlock => ({ kind: 'shelf', shelf, style: i === 0 ? first : i === 1 ? second : 'row' }));
  const artists: MoodBlock = { kind: 'artists' };
  const rest = style === 'pages' ? [artists, ...blocks] : [...blocks.slice(0, 1), artists, ...blocks.slice(1)];
  return [{ kind: 'hero' }, { kind: 'songs' }, ...rest];
}

/** The artists behind a mood's songs, in order, pictured by one of their songs. */
export function songArtists(songs: Track[], max = 12): Artist[] {
  const seen = new Map<string, Artist>();
  for (const t of songs) {
    const a = t.artists.find((x) => x.id);
    if (a?.id && !seen.has(a.id)) seen.set(a.id, { kind: 'artist', id: a.id, name: a.name, artwork: t.artwork });
  }
  return [...seen.values()].slice(0, max);
}
