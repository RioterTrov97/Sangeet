import type { LyricsLookup } from '../lyrics/types';
import type { Track } from '../youtube/models';

/**
 * Turns CarPlay's lyrics button off for a song without lyrics. Only a sure "none" does that: while they are looked up, or when that
 * failed, the button stays on, as the list it opens says so.
 */
export function createLyricsButton(deps: { lookup: (t: Track) => Promise<LyricsLookup>; setDisabled: (trackId: string, off: boolean) => void }) {
  let id: string | undefined;
  let settled = false;
  const disabled = new Set<string>();

  function look(track: Track): void {
    settled = false;
    deps.lookup(track).then(
      ({ status }) => {
        if (track.id === id) settled = status !== 'failed';
        const off = status === 'none';
        if (off === disabled.has(track.id)) return;
        if (off) disabled.add(track.id);
        else disabled.delete(track.id);
        deps.setDisabled(track.id, off);
      },
      () => {},
    );
  }

  return {
    /** Runs on every player change; looks a song up once. */
    update(track: Track | undefined) {
      if (track?.id === id) return;
      id = track?.id;
      if (track) look(track);
    },
    /** The connection is back, or the car connected: a lookup that failed runs again. */
    retry(track: Track | undefined) {
      if (track && (track.id !== id || !settled)) {
        id = track.id;
        look(track);
      }
    },
    /** A press that was already on its way when the button went off is ignored. */
    isDisabled: (trackId: string | undefined) => !!trackId && disabled.has(trackId),
  };
}
