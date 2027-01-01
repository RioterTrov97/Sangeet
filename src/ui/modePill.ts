/** The segments of the player's Song | Video pill. A lone segment is selected and cannot be tapped. */
export type PillItem = { key: 'song' | 'video'; label: string; a11y?: string };

/**
 * Every song has both tabs: without a video, the Video tab offers some (see VideoTab). CarPlay plays songs only, so the pill says so.
 * Controlling a TV, the switch is the TV's: a lone "Song" when the TV has no video for it, and during CarPlay.
 */
export function pillItems(p: { carPlay: boolean; remote: boolean; /** What the TV reports; undefined while it has not said. */ tvHasVideo?: boolean }): PillItem[] {
  if (p.carPlay) return [p.remote ? { key: 'song', label: 'Song' } : { key: 'song', label: 'CarPlay', a11y: 'Playing in CarPlay, songs only' }];
  if (p.remote && p.tvHasVideo === false) return [{ key: 'song', label: 'Song' }];
  return [
    { key: 'song', label: 'Song' },
    { key: 'video', label: 'Video' },
  ];
}
