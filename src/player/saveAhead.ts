import { Platform } from 'react-native';

import StreamProxy from '../../modules/stream-proxy';
import { isAvailableOffline } from '../downloads/autoCache';
import { isOffline, onNetChange, useNet } from '../downloads/net';
import { downloadSettings, useDownloadSettings } from '../downloads/settings';
import { log } from '../util/log';
import type { Track } from '../youtube/models';
import { prefetch } from './proxy';
import { remoteRoute } from './remoteFlag';
import { playerState, usePlayerStore } from './store';

/**
 * Songs to save ahead: the next songs of the queue (Settings > Downloads, 1 to 10) are resolved and saved whole, nearest
 * first, a couple at a time. The plan follows the queue, the setting and the network. With automatic storage off (and on
 * TV) nothing is saved: the next two are only resolved, so Next starts fast.
 */
const WARM = 2;
const AT_ONCE = 2;
/** A save that has not finished by then no longer holds up the ones behind it. */
const GIVE_UP_MS = 120_000;
/** A song that failed (or is still saving) is not started again before this. */
const AGAIN_MS = 5 * 60_000;

const saving = () => !Platform.isTV && downloadSettings().autoCacheMb > 0;

/** How many upcoming songs to get ready now. */
export function aheadCount(s: { saves: boolean; autoAhead: number; aheadOnMobile: boolean; wifi: boolean }): number {
  if (!s.saves) return WARM;
  return s.wifi || s.aheadOnMobile ? s.autoAhead : 1;
}

const count = () => aheadCount({ ...downloadSettings(), saves: saving(), wifi: useNet.getState().wifi });
const ids = (l: readonly Track[]) => l.map((t) => t.id);
const upcoming = (n: number): string[] => {
  const s = playerState();
  return s.index < 0 ? [] : ids(s.queue.slice(s.index + 1, s.index + 1 + n));
};

/** The current song and those saved ahead of it: they are not removed to make room. */
export function aheadProtected(): Set<string> {
  const s = playerState();
  const n = saving() ? Math.max(WARM, downloadSettings().autoAhead) : WARM;
  return new Set(ids(s.queue.slice(Math.max(0, s.index), Math.max(0, s.index) + n + 1)));
}

let active = false;
const running = new Map<string, ReturnType<typeof setTimeout>>();
const tried = new Map<string, number>();
let told = '';

function done(id: string): void {
  clearTimeout(running.get(id));
  if (running.delete(id)) pump();
}

/** The proxy saves only the song playing and the planned ones; what the player preloads beyond them is just streamed. */
function tellProxy(): void {
  const s = playerState();
  const cur = s.queue[s.index]?.id;
  const list = cur ? [cur, ...upcoming(count())] : null;
  const key = list?.join() ?? '';
  if (key === told) return;
  told = key;
  StreamProxy.setSaveable?.(list);
}

function pump(): void {
  if (!active || remoteRoute.handlers || isOffline()) return;
  const saves = saving();
  const now = Date.now();
  const next = upcoming(count());
  // Songs that left the plan (another queue) hold nothing up.
  for (const [id, timer] of running) {
    if (next.includes(id)) continue;
    clearTimeout(timer);
    running.delete(id);
  }
  for (const id of next) {
    if (running.size >= AT_ONCE) return;
    if (running.has(id) || now - (tried.get(id) ?? -Infinity) < AGAIN_MS || isAvailableOffline(id)) continue;
    if (tried.size > 200) tried.clear();
    tried.set(id, now);
    running.set(id, setTimeout(() => done(id), GIVE_UP_MS));
    // Saving starts once the proxy knows the stream; `onSongCached` or `onSongNotSaved` then ends the wait.
    void prefetch(id).then((ok) => (!ok || !saves) && done(id));
  }
}

function replan(): void {
  tellProxy();
  pump();
}

let started = false;
/** A song started: get the next ones ready, and keep the plan up to date from now on. */
export function saveAhead(): void {
  active = true;
  if (!started) {
    started = true;
    StreamProxy.addListener('onSongCached', ({ id }) => done(id));
    StreamProxy.addListener('onSongNotSaved', ({ id }) => done(id));
    usePlayerStore.subscribe((s, p) => (s.queue !== p.queue || s.index !== p.index) && replan());
    useDownloadSettings.subscribe((s, p) => {
      if (s.autoAhead === p.autoAhead && s.aheadOnMobile === p.aheadOnMobile && s.autoCacheMb === p.autoCacheMb) return;
      if (s.autoCacheMb !== p.autoCacheMb) tried.clear(); // resolved only until now
      replan();
    });
    onNetChange(replan);
    log('queue', `save ahead: ${count()} song(s)`);
  }
  replan();
}
