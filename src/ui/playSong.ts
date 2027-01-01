import type { PlayOpts } from '../player';
import type { Track } from '../youtube/models';
import { itemSubtitle } from './itemText';
import { openPlaying } from './opening';

/**
 * A user tapping one song: opens the full player on it at once and starts it (the list queues behind it). Play
 * buttons on cards and rows, and "Play all", use it too. Play / Shuffle at the top of an open album, artist or playlist call
 * `playTracks` directly and stay on the page. Also right when controlling a TV
 * (the player shows the remote state).
 */
export function playSong(tracks: Track[], index: number, opts?: PlayOpts): void {
  const track = tracks[index];
  if (!track) return;
  openPlaying({ title: track.title, subtitle: itemSubtitle(track), art: track.artwork, track }, () => ({ tracks, index, opts }));
}
