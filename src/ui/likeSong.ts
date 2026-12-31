import { toggleLike } from '../library/store';
import { showNotice } from '../util/notice';
import type { Track } from '../youtube/models';
import { tap } from './haptic';

/** Heart buttons outside the player: likes / unlikes the song and says where it went. */
export function likeSong(track: Track): void {
  tap();
  showNotice(toggleLike(track) ? 'Added to Liked Songs' : 'Removed from Liked Songs', 2000);
}
