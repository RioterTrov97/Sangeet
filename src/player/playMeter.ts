import type { Track } from '../youtube/models';

/** A play counts after half the song or 4 minutes, whichever comes first (Last.fm's rule). */
export const countAfter = (durationSec: number): number => Math.min((durationSec > 0 ? durationSec : 120) / 2, 240);
/** Leaving a song with Next before this many seconds heard is a skip. */
export const SKIP_BELOW_SEC = 30;

export type Listened = { track: Track; plays: number; skips: number; seconds: number };
export type MeterState = { queue: Track[]; index: number; position: number; duration: number };

/**
 * Turns player-store snapshots into listening counts. Time is added from small forward steps of the position only, so seeking adds
 * nothing. A play is reported the moment it counts (the app may be killed later); the remaining seconds follow when the song ends.
 */
export class PlayMeter {
  private track?: Track;
  private queue?: Track[];
  private index = -1;
  private heard = 0;
  private reported = 0;
  private counted = false;
  private pos = 0;
  private at = 0;

  constructor(private readonly emit: (l: Listened) => void) {}

  update(s: MeterState, now: number): void {
    const cur = s.queue[s.index];
    if (cur?.id !== this.track?.id) {
      // Next: the following song of the same queue, not a pick from a list or a new queue.
      const next = !!cur && s.queue === this.queue && s.index === this.index + 1;
      this.close(next);
      this.track = cur;
      this.begin(s.position, now);
    } else if (cur) {
      const step = s.position - this.pos;
      const dur = s.duration || cur.durationSec || 0;
      if (this.counted && step < 0 && s.position < 3 && this.heard >= dur * 0.5 && this.pos > dur - 5) {
        this.close(false); // repeat one: the same song starts again
        this.begin(s.position, now);
      } else if (step > 0 && step <= (now - this.at) / 1000 + 2) {
        this.heard += step;
        if (!this.counted && this.heard >= countAfter(dur)) {
          this.counted = true;
          this.report(1, 0);
        }
      }
      if (step !== 0) {
        this.pos = s.position;
        this.at = now;
      }
    }
    this.queue = s.queue;
    this.index = s.index;
  }

  /** Reports what is left of the current song without ending it (app going to the background). */
  flush(): void {
    if (this.counted) this.report(0, 0);
  }

  /** Forgets the current song (playback moved to a TV, counting was turned off). */
  reset(): void {
    this.track = undefined;
    this.queue = undefined;
    this.index = -1;
    this.begin(0, 0);
  }

  private begin(pos: number, now: number): void {
    this.heard = this.reported = 0;
    this.counted = false;
    this.pos = pos;
    this.at = now;
  }

  private close(next: boolean): void {
    if (!this.track) return;
    const skipped = next && !this.counted && this.heard >= 1 && this.heard < SKIP_BELOW_SEC;
    this.report(0, skipped ? 1 : 0);
  }

  private report(plays: number, skips: number): void {
    const seconds = Math.round(this.heard - this.reported);
    if (!this.track || (!plays && !skips && seconds < 1)) return;
    this.reported += seconds;
    this.emit({ track: this.track, plays, skips, seconds });
  }
}
