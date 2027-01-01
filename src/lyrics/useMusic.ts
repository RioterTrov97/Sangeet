import { useMemo, useState } from 'react';
import { useAnimatedReaction, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { usePlayerStore } from '../player/store';
import { musicLeft, withMusic, type LyricRow, type MusicPart } from './music';
import type { LrcLine } from './types';

/** The lines plus the music parts of the playing song. `offsetMs` is what the view adds to the clock to get song time. */
export function useLyricRows(lines: LrcLine[], offsetMs: number): LyricRow[] {
  const duration = usePlayerStore((s) => Math.round(s.duration));
  const end = duration ? Math.round(duration + offsetMs / 1000) : undefined;
  return useMemo(() => withMusic(lines, end), [lines, end]);
}

/** Seconds left in a music part, from the lyrics clock: one state change a second while it plays, none otherwise. */
export function useMusicLeft(part: MusicPart, clock: SharedValue<number>, offsetSV: SharedValue<number>): number {
  const [left, setLeft] = useState(() => Math.ceil(part.to - part.from));
  useAnimatedReaction(
    () => musicLeft(part, clock.value + offsetSV.value / 1000),
    (now, prev) => {
      if (now !== prev) scheduleOnRN(setLeft, now);
    },
    [part],
  );
  return left;
}
