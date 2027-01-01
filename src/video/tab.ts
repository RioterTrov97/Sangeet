/** The player's Video tab: what it shows, and when a chosen video is another recording that plays on its own times. Pure. */
import type { VideoLabel } from './match';
import { LYRICS_MAP_LIMIT_S, SAME_LENGTH_S } from './timeline';

export type VideoTabView = 'playing' | 'local' | 'offline' | 'looking' | 'list' | 'failed' | 'none';

/** `suggestions` is how many videos there are to offer; undefined while that is not known. */
export function videoTabView(p: { playing: boolean; local: boolean; offline: boolean; looking: boolean; failed: boolean; suggestions: number | undefined }): VideoTabView {
  if (p.playing) return 'playing';
  if (p.local) return 'local';
  if (p.offline) return 'offline';
  if (p.looking) return 'looking';
  if (p.suggestions) return 'list';
  return p.failed || p.suggestions === undefined ? 'failed' : 'none';
}

/**
 * True when a video the user chose is not the song's own recording: it then plays from its start on its own times, and leaving it
 * resumes the song where it was left. A known offset means the two were matched by sound, so they are the same recording. A live version
 * or a cover counts as soon as the lengths differ; anything else may have a short intro.
 */
export function isOtherRecording(p: { songSec?: number; videoSec?: number; label?: VideoLabel; offsetKnown: boolean }): boolean {
  if (p.offsetKnown) return false;
  const version = p.label === 'Live' || p.label === 'Cover';
  if (!p.songSec || !p.videoSec) return version;
  return Math.abs(p.videoSec - p.songSec) > (version ? SAME_LENGTH_S : LYRICS_MAP_LIMIT_S);
}

/** An automatic video that is longer or shorter than the song by more than this is offered, not played. */
export const MAX_AUTO_DIFF_S = 60;
/** True when both lengths are known and too far apart for a video to play by itself. */
export const lengthsDiffer = (songSec: number | undefined, videoSec: number | undefined): boolean => !!songSec && !!videoSec && Math.abs(videoSec - songSec) > MAX_AUTO_DIFF_S;

/** The line under a chosen video: "Live version, from Harbour Lights". */
export function videoCaption(label: VideoLabel, channel: string | undefined): string {
  const what = label === 'Live' ? 'Live version' : label;
  return channel ? `${what}, from ${channel}` : what;
}
