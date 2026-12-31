import { getDb } from '../db/client';
import * as plays from '../db/plays';
import { playlistsWith } from '../db/repo';
import { syncGroupDownload } from '../downloads/manager';
import { useNet } from '../downloads/net';
import { isLocalId } from '../local/id';
import { useLibraryStore } from '../library/store';
import { log, logWarn } from '../util/log';
import type { Artwork, Track } from '../youtube/models';
import { fitToLength, likedNotLately, partTitle, shuffled, timeable } from './pick';
import { mixSettings, setMixSettings } from './settings';

/**
 * Your Mixes: playable lists made from what is listened to on this phone (db/plays.ts) and Liked Songs. Lists are built when asked
 * for and kept until a play is counted, the likes, the list size or the time of day change; nothing runs while a song starts.
 */
export type MixId = 'most-played' | 'timed' | 'forgotten' | 'liked-not-lately' | 'time-of-day' | 'new-to-you' | 'skipped';
export type MixSummary = { id: MixId; title: string; subtitle: string; count: number; artwork: Artwork[] };
export type Period = 'week' | 'month' | 'year';
export const PERIOD_DAYS: Record<Period, number> = { week: 7, month: 30, year: 365 };

/** A list with fewer songs stays hidden. */
export const MIN_SONGS = 5;
export const MIX_MINUTES = [15, 30, 45, 60] as const;
/** Lists that make sense to keep downloaded (the others change through the day). */
export const OFFLINE_MIXES: ReadonlySet<string> = new Set(['most-played', 'forgotten', 'liked-not-lately', 'new-to-you']);

const now = () => Date.now();
const guard = <T>(what: string, fallback: T, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    logWarn('mixes', `${what} failed`, e instanceof Error ? e.message : e);
    return fallback;
  }
};

let rev = 0;
const listeners = new Set<() => void>();
export const mixesRev = (): number => rev;
export const onMixesChange = (fn: () => void) => (listeners.add(fn), () => void listeners.delete(fn));
/** A play was counted or the data was cleared: lists are built again the next time they are shown. */
export function mixesChanged(): void {
  rev++;
  listeners.forEach((l) => l());
}

const cache = new Map<string, unknown>();
let cacheKey = '';
let cacheLiked: unknown;
function cached<T>(name: string, make: () => T): T {
  const at = now();
  const { liked, playlistsRev } = useLibraryStore.getState();
  const key = `${rev}:${mixSettings().size}:${plays.dayOf(at)}:${plays.partOf(at)}:${playlistsRev}`;
  if (key !== cacheKey || liked !== cacheLiked) cache.clear();
  cacheKey = key;
  cacheLiked = liked;
  if (!cache.has(name)) cache.set(name, make());
  return cache.get(name) as T;
}

const size = () => mixSettings().size;
const today = () => plays.dayOf(now());
const tracksOf = (l: plays.Counted[]): Track[] => l.map((x) => x.track);

export const mostPlayed = (p: Period): plays.Counted[] => guard('most played', [], () => cached(`top:${p}`, () => plays.topSongs(getDb(), today(), PERIOD_DAYS[p], size())));
export const mostPlayedArtists = (p: Period): plays.CountedArtist[] => guard('artists', [], () => cached(`artists:${p}`, () => plays.topArtistsPlayed(getDb(), today(), PERIOD_DAYS[p], size())));
export const listened = (p: Period): number => guard('time', 0, () => cached(`time:${p}`, () => plays.secondsListened(getDb(), today(), PERIOD_DAYS[p])));
export const forgotten = (): plays.Counted[] => guard('forgotten', [], () => cached('forgotten', () => plays.forgottenSongs(getDb(), today(), size())));

/** Favourites for a timed mix: the year's most played songs and Liked Songs. */
const favourites = (): Track[] =>
  guard('favourites', [], () =>
    cached('favourites', () => {
      const top = tracksOf(plays.topSongs(getDb(), today(), 365, 200));
      const have = new Set(top.map((t) => t.id));
      return [...top, ...shuffled(useLibraryStore.getState().liked.filter((t) => !have.has(t.id)), today()).slice(0, 300)].filter(timeable);
    }),
  );
/** Minutes of music the favourites hold: a timed mix longer than that is not offered. */
export const favouriteMinutes = (): number => favourites().reduce((n, t) => n + (t.durationSec ?? 0), 0) / 60;
/** Favourites that last about `minutes`; another `seed` gives another pick. */
export const timedMix = (minutes: number, seed: string | number = today()): Track[] => fitToLength(shuffled(favourites(), seed), minutes * 60);

/** The month, or the year while the month has too few songs. */
export const defaultPeriod = (): Period => (mostPlayed('month').length >= MIN_SONGS ? 'month' : 'year');

const nowPart = () => ({ part: plays.partOf(now()), weekend: plays.isWeekendDay(today()) });

/** The songs of a list, by id. Unknown ids give nothing. */
export function mixTracks(id: string): Track[] {
  switch (id) {
    case 'most-played': return tracksOf(mostPlayed(defaultPeriod()));
    case 'timed': return timedMix(30);
    case 'forgotten': return tracksOf(forgotten());
    case 'liked-not-lately':
      return guard(id, [], () =>
        cached(id, () => likedNotLately(useLibraryStore.getState().liked, plays.playedSince(getDb(), today(), 30), plays.playedSince(getDb(), today(), plays.KEEP_DAYS), size())),
      );
    case 'time-of-day':
      return guard(id, [], () => cached(id, () => tracksOf(plays.songsForPart(getDb(), today(), nowPart().part, nowPart().weekend, size()))));
    case 'new-to-you': return guard(id, [], () => cached(id, () => tracksOf(plays.newSongs(getDb(), today(), size()))));
    case 'skipped': return skippedPlaces().map((s) => s.track);
    default: return [];
  }
}

export function mixInfo(id: string): { title: string; subtitle: string } {
  switch (id) {
    case 'most-played': return { title: 'Most played', subtitle: `Your top ${size()} this week, month or year` };
    case 'timed': return { title: 'A mix that fits your time', subtitle: 'Favourites for 15 to 60 minutes' };
    case 'forgotten': return { title: 'Forgotten favourites', subtitle: 'Played a lot, not heard for 2 months' };
    case 'liked-not-lately': return { title: 'Liked, not played lately', subtitle: 'Liked songs waiting for you' };
    case 'time-of-day': return { title: partTitle(nowPart().part, nowPart().weekend), subtitle: 'What you usually play at this time' };
    case 'new-to-you': return { title: 'New to you', subtitle: 'First heard this month and played again' };
    case 'skipped': return { title: 'Songs you keep skipping', subtitle: 'In your playlists and Liked Songs' };
    default: return { title: 'Mix', subtitle: '' };
  }
}

const ORDER: MixId[] = ['timed', 'most-played', 'time-of-day', 'forgotten', 'liked-not-lately', 'new-to-you', 'skipped'];
/** Lists with enough songs to show. */
export function listMixes(): MixSummary[] {
  return cached('list', () =>
    ORDER.flatMap((id) => {
      // Most played counts the year, so a quiet month does not hide it.
      const tracks = id === 'most-played' ? tracksOf(mostPlayed('year')) : mixTracks(id);
      if (tracks.length < (id === 'skipped' ? 1 : MIN_SONGS) || (id === 'timed' && favouriteMinutes() < MIX_MINUTES[0])) return [];
      return [{ id, ...mixInfo(id), count: tracks.length, artwork: tracks[0].artwork }];
    }),
  );
}
let any = false;
/** Is there anything to open? Once there is, it is not worked out again (it is asked for on every play). */
export const hasMixes = (): boolean => (any ||= listMixes().length > 0);

export type SkippedPlace = { track: Track; skips: number; starts: number; liked: boolean; playlists: { id: string; name: string }[] };
/** Songs usually skipped that sit in Liked Songs or a playlist made in the app (the places they can be taken out of). */
export const skippedPlaces = (): SkippedPlace[] =>
  guard('skipped', [], () => {
    const rows = cached('skipped', () => plays.skippedSongs(getDb(), today(), 100));
    const where = playlistsWith(getDb(), rows.map((r) => r.track.id));
    const liked = new Set(useLibraryStore.getState().liked.map((t) => t.id));
    return rows
      .map((r) => ({ track: r.track, skips: r.skips, starts: r.skips + r.plays, liked: liked.has(r.track.id), playlists: where.get(r.track.id) ?? [] }))
      .filter((r) => r.liked || r.playlists.length);
  });

export function clearListening(): void {
  guard('clear', undefined, () => plays.clearPlays(getDb()));
  any = false;
  mixesChanged();
}

// ---- kept offline ----

/** Downloads the songs new to the kept-offline mixes and drops the ones that left. Only on Wi-Fi. */
export function syncOfflineMixes(only?: string): void {
  if (!useNet.getState().wifi) return;
  for (const id of mixSettings().offline) {
    if (only && id !== only) continue;
    const tracks = mixTracks(id).filter((t) => !isLocalId(t.id));
    if (tracks.length < MIN_SONGS) continue; // nothing to compare with yet (or the data was cleared): keep what is there
    guard('offline', undefined, () => syncGroupDownload({ kind: 'mix', id, name: mixInfo(id).title }, tracks));
    log('mixes', `kept offline ${id}: ${tracks.length} songs`);
  }
}

let syncedDay = 0;
/** Once a day, and after a mix was turned on away from Wi-Fi. */
export function syncOfflineMixesDaily(): void {
  if (syncedDay === today() || !useNet.getState().wifi) return;
  syncedDay = today();
  syncOfflineMixes();
}

/** Marks a mix as kept offline (or not). Its songs are saved now on Wi-Fi, else as soon as there is Wi-Fi. */
export function setMixOffline(id: string, on: boolean): void {
  const rest = mixSettings().offline.filter((x) => x !== id);
  setMixSettings({ offline: on ? [...rest, id] : rest });
  if (!on) return;
  if (useNet.getState().wifi) syncOfflineMixes(id);
  else syncedDay = 0;
}
