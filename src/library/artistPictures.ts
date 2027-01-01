import { create } from 'zustand';

import { getJson, setJson } from '../util/storage';
import type { Artwork } from '../youtube/models';

/**
 * The picture at the top of each artist's page, kept once the page has been loaded. An artist known only from played songs has a
 * song's cover instead of a photo, and lists can carry another photo than the page, so lists show this one when it is known.
 */
const KEY = 'library.artistPictures.v1';
const MAX = 500;

/** Artist id -> picture, oldest first. */
export const useArtistPictures = create<Record<string, Artwork>>(() => getJson<Record<string, Artwork>>(KEY) ?? {});

export function artistPicture(id: string): Artwork[] | undefined {
  const known = useArtistPictures.getState()[id];
  return known && [known];
}

/** Remembers the picture of an artist page that was just loaded. */
export function saveArtistPicture(id: string, page: Artwork[]): void {
  const known = useArtistPictures.getState();
  if (!page.length || known[id]?.url === page[0].url) return;
  const { [id]: _old, ...rest } = known;
  const next = Object.fromEntries([...Object.entries(rest), [id, page[0]]].slice(-MAX)) as Record<string, Artwork>;
  useArtistPictures.setState(next, true);
  setJson(KEY, next);
}

/** `artist` with its page's picture when that is known. */
export const withPicture = <T extends { id: string; artwork: Artwork[] }>(artist: T): T => {
  const artwork = artistPicture(artist.id);
  return artwork ? { ...artist, artwork } : artist;
};
