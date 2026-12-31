import type { Track } from '../youtube/models';

/** Pure list building for Your Mixes. */

/** Small stable hash of a string (order that looks random but never changes). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The same `list` in an order that depends only on `seed`. */
export const shuffled = <T extends { id: string }>(list: readonly T[], seed: string | number): T[] =>
  list.map((x) => ({ x, k: hash(`${seed}:${x.id}`) })).sort((a, b) => a.k - b.k).map((e) => e.x);

const MAX_SONG_SEC = 15 * 60; // no hour-long mixes or podcasts in a timed list
export const timeable = (t: Track): boolean => !!t.durationSec && t.durationSec >= 60 && t.durationSec <= MAX_SONG_SEC;

/** Songs of `pool`, in order, that together last about `targetSec`: fills up without going over, then swaps in the best last song. */
export function fitToLength(pool: readonly Track[], targetSec: number): Track[] {
  const out: Track[] = [];
  const rest: Track[] = [];
  let left = targetSec;
  for (const t of pool) {
    if (!timeable(t)) continue;
    if (t.durationSec! <= left) {
      out.push(t);
      left -= t.durationSec!;
    } else rest.push(t);
  }
  const last = rest.reduce<Track | undefined>((best, t) => (Math.abs(left - t.durationSec!) < Math.abs(left - (best?.durationSec ?? 0)) ? t : best), undefined);
  if (last) out.push(last);
  return out;
}

/** Liked songs that were not played lately, never-played ones first. The order is stable, so a kept-offline copy hardly changes. */
export const likedNotLately = (liked: readonly Track[], recent: ReadonlySet<string>, everPlayed: ReadonlySet<string>, limit: number): Track[] =>
  shuffled(liked.filter((t) => !recent.has(t.id)), 'liked')
    .sort((a, b) => Number(everPlayed.has(a.id)) - Number(everPlayed.has(b.id)))
    .slice(0, limit);

export const DAY_PARTS = ['nights', 'mornings', 'afternoons', 'evenings'] as const;
export const partTitle = (part: 0 | 1 | 2 | 3, weekend: boolean): string => `${weekend ? 'Weekend' : 'Weekday'} ${DAY_PARTS[part]}`;

/** "4 hr 10 min", "35 min". */
export function listenedText(seconds: number): string {
  const min = Math.round(seconds / 60);
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  return h >= 100 || min % 60 === 0 ? `${h} hr` : `${h} hr ${min % 60} min`;
}
