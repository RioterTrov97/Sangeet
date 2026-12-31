import { getJson, setJson } from '../../util/storage';

/**
 * Since late 2026 YouTube refuses (403) every byte of many VISIONOS audio and video URLs past the first MiB, which cuts a song after
 * about a minute. Not every file is cut, so a whole one says nothing about the next: each song is checked until a cut one is seen.
 * From then on everything loads through the HLS segments (hls.ts) for a few hours, without checking.
 */
const KEY = 'stream.cutoff.v2';
export const REMEMBER_MS = 6 * 3600_000;

let seenAt: number | undefined;

/** A cut file was seen in the last hours. */
export function cutoffSeen(now = Date.now()): boolean {
  seenAt ??= getJson<number>(KEY) ?? 0;
  return now >= seenAt && now - seenAt < REMEMBER_MS;
}

export function noteCutoff(now = Date.now()): void {
  seenAt = now;
  setJson(KEY, now);
}
