import { useEffect, useState } from 'react';

import type { LyricsState } from '../lyrics/useLyrics';

/** What the lyrics button shows. `on`: the lyrics are open. `looking`: dimmed. `none`: dimmed and crossed out. `failed`: a retry button. */
export type LyricsButtonState = 'on' | 'ready' | 'looking' | 'none' | 'failed';

/** How long a lookup may take before the button dims; most answers come from the cache at once. */
export const LOOKING_AFTER_MS = 300;

export const hasLyrics = (l: LyricsState['lyrics']): boolean => !!(l?.synced?.length || l?.plain?.trim());

/** Whether the lyrics are on screen: wanted, and there are some. While the next song's are looked up, the view that is up stays up. */
export function lyricsShown(p: { want: boolean; shown: boolean; status: LyricsState['status']; has: boolean }): boolean {
  return p.want && (p.status === 'loading' ? p.shown : p.has);
}

export function lyricsButton(p: { shown: boolean; status: LyricsState['status']; has: boolean }): LyricsButtonState {
  if (p.shown) return 'on';
  if (p.status === 'loading') return 'looking';
  if (p.has) return 'ready';
  return p.status === 'failed' ? 'failed' : 'none';
}

/** The lyrics choice of a player. It is kept over songs without lyrics, so they come back with the next song that has them. */
export function useLyricsView(status: LyricsState['status'], has: boolean) {
  const [want, setWant] = useState(false);
  const [was, setWas] = useState(false);
  const shown = lyricsShown({ want, shown: was, status, has });
  if (shown !== was) setWas(shown);
  const button = useSteady(lyricsButton({ shown, status, has }));
  const show = (on: boolean) => (setWant(on), setWas(on));
  return { shown, button, show };
}

/** Keeps the last look for a moment when a lookup starts, so the button does not flash at every song. */
function useSteady(now: LyricsButtonState): LyricsButtonState {
  const [last, setLast] = useState<LyricsButtonState>('ready');
  const [slow, setSlow] = useState(false);
  const looking = now === 'looking';
  // Closing the lyrics while they load leaves a button that looks ready, not one that is on.
  const settled = now === 'on' ? 'ready' : now;
  if (!looking && settled !== last) setLast(settled);
  useEffect(() => {
    if (!looking) return;
    const t = setTimeout(() => setSlow(true), LOOKING_AFTER_MS);
    return () => {
      clearTimeout(t);
      setSlow(false);
    };
  }, [looking]);
  return looking && !slow ? last : now;
}
