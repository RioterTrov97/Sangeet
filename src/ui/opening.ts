import { create } from 'zustand';

import { playTracks, type PlayOpts } from '../player';
import { isRemote } from '../player/remoteFlag';
import { playerState, setPlayerState, usePlayerStore } from '../player/store';
import { logWarn } from '../util/log';
import type { Artwork, Track } from '../youtube/models';
import { openPlayer } from './nav';

/** What was tapped, shown by the full player until the queue has it. */
export type Opening = {
  title: string;
  subtitle?: string;
  art: Artwork[];
  /** Set when the song itself is known (not for a playlist that still has to load). */
  track?: Track;
  /** It could not be loaded; `retry` tries again. */
  failed?: boolean;
  retry: () => void;
};

export const useOpening = create<{ item?: Opening }>(() => ({}));

let run = 0;

/** Closing the player drops a failed attempt, so it does not cover the next song. */
export function dropFailedOpening(): void {
  if (useOpening.getState().item?.failed) useOpening.setState({ item: undefined });
}

type Start = { tracks: Track[]; index?: number; opts?: PlayOpts };

/**
 * Opens the full player at once on `what`, then starts what `load` gives. The player shows `what` with a spinner until the queue
 * has it, and a retry when it cannot be loaded. Something else started meanwhile wins: a slow playlist never replaces it.
 */
export function openPlaying(what: Omit<Opening, 'retry' | 'failed'>, load: () => Start | Promise<Start>): void {
  const id = ++run;
  const { source } = playerState();
  const item: Opening = { ...what, retry: () => openPlaying(what, load) };
  useOpening.setState({ item });
  let before: Track[] | undefined; // the queue `playTracks` replaces, once it is asked to
  let over = false;
  const finish = () => {
    if (over) return;
    over = true;
    off();
    if (id === run) useOpening.setState({ item: undefined });
  };
  const off = usePlayerStore.subscribe((s) => {
    if (!before) return void (s.source !== source && finish()); // something else started while this one was loading
    if (s.queue === before) return;
    finish();
    // Spinner from the tap on, without the wait that hides a short buffering between songs. A TV reports its own state.
    if (s.status === 'buffering' && !isRemote()) setPlayerState({ starting: true });
  });
  const start = ({ tracks, index = 0, opts }: Start): Promise<void> | void => {
    if (over || id !== run) return finish();
    if (!tracks.length) throw new Error('no songs');
    before = playerState().queue;
    return playTracks(tracks, index, opts).then(finish);
  };
  const fail = (e: unknown) => {
    logWarn('ui', `could not start "${what.title}"`, e instanceof Error ? e.message : e);
    if (over) return;
    over = true;
    off();
    if (id === run) useOpening.setState({ item: { ...item, failed: true } });
  };
  openPlayer();
  try {
    const got = load();
    void (got instanceof Promise ? got.then(start) : Promise.resolve(start(got))).catch(fail);
  } catch (e) {
    fail(e);
  }
}
