import { AppState } from 'react-native';

import { getDb } from '../db/client';
import { addPlay, prunePlays, seedPlays } from '../db/plays';
import { mixesChanged, syncOfflineMixesDaily } from '../mixes';
import { mixSettings, useMixSettings } from '../mixes/settings';
import { onNetChange } from '../downloads/net';
import { logWarn } from '../util/log';
import { PlayMeter } from './playMeter';
import { remoteRoute } from './remoteFlag';
import { usePlayerStore } from './store';

let started = false;

/** Phone: counts what is listened to on this phone (Your Mixes). Songs a TV plays for the phone are not counted. */
export function startPlayLog(): void {
  if (started) return;
  started = true;
  const safe = (what: string, fn: () => void) => {
    try {
      fn();
    } catch (e) {
      logWarn('mixes', `${what} failed`, e instanceof Error ? e.message : e);
    }
  };
  const meter = new PlayMeter((l) => safe('count', () => {
    addPlay(getDb(), l.track, l);
    if (l.plays || l.skips) mixesChanged();
  }));
  usePlayerStore.subscribe((s) => {
    if (remoteRoute.handlers || !mixSettings().learn) return meter.reset();
    meter.update(s, Date.now());
  });
  useMixSettings.subscribe((s) => !s.learn && meter.reset());
  // Mixes kept offline follow what was played.
  const syncDaily = () => safe('offline sync', syncOfflineMixesDaily);
  AppState.addEventListener('change', (st) => (st === 'active' ? syncDaily() : meter.flush()));
  // Not in the way of the launch.
  setTimeout(() => safe('setup', () => {
    seedPlays(getDb());
    prunePlays(getDb());
    mixesChanged();
  }), 4000);
  setTimeout(() => (syncDaily(), onNetChange(syncDaily)), 15_000);
}
