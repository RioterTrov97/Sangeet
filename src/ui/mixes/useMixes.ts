import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';

import { useLibraryStore } from '../../library/store';
import { mixesRev } from '../../mixes';
import { useMixSettings } from '../../mixes/settings';

/**
 * Something built from the listening data. Built when the screen opens and again each time it comes back into view, so a list never
 * moves under the finger while its songs play. Likes, playlists and the list size apply at once.
 */
export function useBuilt<T>(make: () => T, key = ''): T {
  const [seen, setSeen] = useState(() => `${mixesRev()}`);
  useFocusEffect(useCallback(() => setSeen(`${mixesRev()}:${new Date().toDateString()}:${new Date().getHours()}`), []));
  const size = useMixSettings((s) => s.size);
  const liked = useLibraryStore((s) => s.liked);
  const playlistsRev = useLibraryStore((s) => s.playlistsRev);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => make(), [seen, size, liked, playlistsRev, key]);
}
