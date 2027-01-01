import { useEffect } from 'react';

import { isOffline } from '../downloads/net';
import { saveArtistPicture, useArtistPictures } from '../library/artistPictures';
import type { Artwork } from '../youtube/models';
import { artistQuery } from '../youtube/queries';
import { queryClient } from '../youtube/queryClient';

const waiting = new Set<string>();
let working = false;

/** Loads the pages of the artists on screen that have no picture yet, one at a time. A failed one is asked again when next shown. */
async function work(): Promise<void> {
  if (working) return;
  working = true;
  for (let id: string | undefined; (id = waiting.values().next().value) !== undefined; ) {
    waiting.delete(id);
    if (isOffline()) continue;
    try {
      // Same cache entry as the artist page, which then opens at once.
      saveArtistPicture(id, (await queryClient.fetchQuery(artistQuery(id))).artist.artwork);
    } catch {
      // The list keeps the picture it has.
    }
  }
  working = false;
}

/** The picture from the artist's page, if known (`id` undefined: not an artist). With `load` it is fetched while the row is shown. */
export function useArtistPicture(id: string | undefined, load = false): Artwork[] | undefined {
  const known = useArtistPictures((s) => (id ? s[id] : undefined));
  const missing = load && id && !known ? id : undefined;
  useEffect(() => {
    if (!missing) return;
    waiting.add(missing);
    void work();
    return () => void waiting.delete(missing);
  }, [missing]);
  return known && [known];
}
