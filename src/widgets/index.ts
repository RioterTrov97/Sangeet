import { Platform } from 'react-native';

import HomeWidgets from '../../modules/home-widgets';
import { savedArtworkUrl } from '../downloads/autoCache';
import { getHistory, onHistoryChange } from '../player/history';
import { savedTrack } from '../player/queue';
import { isRemote } from '../player/remoteFlag';
import { playerState, usePlayerStore } from '../player/store';
import { logWarn } from '../util/log';
import { buildSnapshot, needsUpdate, type WidgetSnapshot } from './snapshot';

let started = false;
let shown: WidgetSnapshot | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

function push(): void {
  if (isRemote()) return; // the TV plays: Resume still means the song on this phone
  const s = playerState();
  const now = Date.now();
  const next = buildSnapshot(
    { track: s.queue[s.index] ?? savedTrack(), playing: s.status === 'playing' || s.status === 'buffering', position: s.position, duration: s.duration, history: getHistory(), savedArt: savedArtworkUrl },
    now,
  );
  if (!needsUpdate(shown, next, now)) return;
  shown = next;
  HomeWidgets?.update(JSON.stringify(next)).catch((e: unknown) => logWarn('widgets', 'update failed', e instanceof Error ? e.message : e));
}

/** Collects the burst of changes a song change makes into one update. */
function schedule(): void {
  timer ??= setTimeout(() => {
    timer = undefined;
    push();
  }, 400);
}

/** Boot hook (no React): keeps the Home Screen widgets on the last song and the recent ones. */
export function startWidgets(): void {
  if (started || Platform.OS !== 'ios' || !HomeWidgets) return;
  started = true;
  usePlayerStore.subscribe((s, prev) => {
    const runningOut = !!shown?.playingUntil && s.status === 'playing' && shown.playingUntil - Date.now() < 30_000;
    if (s.queue !== prev.queue || s.index !== prev.index || s.status !== prev.status || runningOut) schedule();
  });
  onHistoryChange(schedule);
  schedule();
}
