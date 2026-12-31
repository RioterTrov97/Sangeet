import type { Album, Artwork, Playlist, Track } from '../youtube/models';

/**
 * Names and covers of the albums and playlists music was last played from. The play history only keeps their ids, so
 * without this a playlist that is not in the library could not be shown in Jump back in. Pure; `ui/home/usePlaces` stores it.
 */
export type SavedPlace = { item: Album | Playlist; /** First covers inside a playlist whose own cover is not known. */ covers?: Artwork[][]; at: number };
export type SavedPlaces = Record<string, SavedPlace>;

export const MAX_PLACES = 60;

/** "playlist:ID" -> its kind and id. */
export function parseSource(source: string): { kind: string; id: string } | undefined {
  const i = source.indexOf(':');
  return i > 0 && i < source.length - 1 ? { kind: source.slice(0, i), id: source.slice(i + 1) } : undefined;
}

/** What to remember about a play that just started. `known` is the item itself when its page is already loaded. */
export function placeOf(source: string | undefined, name: string | undefined, queue: Track[], at: number, known?: Album | Playlist): SavedPlace | undefined {
  const src = source ? parseSource(source) : undefined;
  if (!src || (src.kind !== 'album' && src.kind !== 'playlist')) return undefined;
  if (known) return { item: known, at };
  const first = queue[0];
  if (!name || !first) return undefined;
  if (src.kind === 'album') return { item: { kind: 'album', id: src.id, title: name, artists: first.artists, artwork: first.artwork }, at };
  // One picture per song is plenty for a cover.
  const covers = queue.filter((t) => t.artwork.length).slice(0, 4).map((t) => t.artwork.slice(-1));
  return { item: { kind: 'playlist', id: src.id, title: name, artwork: [] }, covers, at };
}

/** Adds a place, keeping the newest `max`. */
export function addPlace(places: SavedPlaces, source: string, place: SavedPlace, max = MAX_PLACES): SavedPlaces {
  const entries = Object.entries({ ...places, [source]: place });
  return Object.fromEntries(entries.sort((a, b) => b[1].at - a[1].at).slice(0, max));
}

const isPlace = (source: string) => /^(album|playlist|local):./.test(source);

/**
 * Jump back in: what was last played from, newest first, then `more` (YouTube's Listen again). `lookup` turns a source into
 * a card and returns undefined for one that is gone (a deleted playlist) or not known.
 */
export function jumpBackIn<T>(lastPlayed: Record<string, number>, lookup: (source: string) => T | undefined, more: T[], keyOf: (t: T) => string, max = 12): T[] {
  const own = Object.entries(lastPlayed)
    .filter(([s]) => isPlace(s))
    .sort((a, b) => b[1] - a[1])
    .map(([s]) => lookup(s));
  const seen = new Set<string>();
  return [...own, ...more].filter((t): t is T => !!t && (seen.has(keyOf(t)) ? false : (seen.add(keyOf(t)), true))).slice(0, max);
}
