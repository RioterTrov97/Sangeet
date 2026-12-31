import SiriMedia from '../../modules/siri-media';
import { downloadedTracks } from '../downloads/manager';
import { libraryState } from '../library/store';
import { remoteRoute } from '../player/remoteFlag';
import { usePlayerStore } from '../player/store';
import { logWarn } from '../util/log';

/**
 * iOS has no "default music app" an app can claim: Siri learns from what is played where. Each song that starts on this
 * phone is donated once (never one a TV plays). The native side does nothing without the Siri entitlement.
 */
export function startDonations(): void {
  let last: string | undefined;
  usePlayerStore.subscribe((s) => {
    const t = s.queue[s.index];
    if (!t || t.id === last || s.status !== 'playing' || remoteRoute.handlers) return;
    last = t.id;
    try {
      SiriMedia.donatePlay(t.id, t.title, t.artists.map((a) => a.name).join(', '));
    } catch (e) {
      logWarn('siri', 'donation failed', e instanceof Error ? e.message : e);
    }
  });
}

export function syncLibrarySize(): void {
  const { liked, saved, playlists } = libraryState();
  const songs = new Set([...liked, ...downloadedTracks()].map((t) => t.id));
  SiriMedia.setLibrarySize(songs.size + saved.length + playlists.length);
}
