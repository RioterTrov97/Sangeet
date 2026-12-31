import { asc, desc, eq, sql, type SQL } from 'drizzle-orm';

import type { Track } from '../youtube/models';
import { getTracks, upsertTracks } from './repo';
import * as t from './schema';
import type { Db } from './types';

/** Listening counts behind Your Mixes. Every query groups the small `play_days` table; track metadata is read only for the rows returned. */

export const KEEP_DAYS = 366;

/** Local calendar day number (days since 1970-01-01 in the phone's time zone). */
export function dayOf(at: number): number {
  const d = new Date(at);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
}
export type DayPart = 0 | 1 | 2 | 3;
/** 0 night (0-5), 1 morning (5-12), 2 afternoon (12-18), 3 evening (18-24). */
export function partOf(at: number): DayPart {
  const h = new Date(at).getHours();
  return h < 5 ? 0 : h < 12 ? 1 : h < 18 ? 2 : 3;
}
/** 1970-01-01 was a Thursday. */
export const isWeekendDay = (day: number): boolean => [0, 6].includes((((day + 4) % 7) + 7) % 7);

export type PlayDelta = { plays?: number; skips?: number; seconds?: number };

export function addPlay(db: Db, track: Track, delta: PlayDelta, at = Date.now()): void {
  const { plays = 0, skips = 0, seconds = 0 } = delta;
  upsertTracks(db, [track]);
  db.insert(t.playDays)
    .values({ day: dayOf(at), part: partOf(at), trackId: track.id, artistId: track.artists.find((a) => a.id)?.id ?? null, plays, skips, seconds: Math.round(seconds) })
    .onConflictDoUpdate({
      target: [t.playDays.day, t.playDays.part, t.playDays.trackId],
      set: { plays: sql`plays + ${plays}`, skips: sql`skips + ${skips}`, seconds: sql`seconds + ${Math.round(seconds)}` },
    })
    .run();
}

export function prunePlays(db: Db, now = Date.now()): void {
  db.delete(t.playDays).where(sql`${t.playDays.day} <= ${dayOf(now) - KEEP_DAYS}`).run();
}

export function clearPlays(db: Db): void {
  db.delete(t.playDays).run();
}

const SEEDED = 'plays.seeded';
/** Once: copies the plays in `history` (songs that started, so some were skips) so the mixes do not begin empty. */
export function seedPlays(db: Db): void {
  if (db.select().from(t.meta).where(eq(t.meta.key, SEEDED)).get()) return;
  const rows = db.select({ id: t.history.trackId, at: t.history.playedAt }).from(t.history).orderBy(asc(t.history.playedAt)).all();
  const tracks = getTracks(db, [...new Set(rows.map((r) => r.id))]);
  db.run(sql`BEGIN`);
  try {
    for (const r of rows) {
      const tr = tracks.get(r.id);
      if (tr) addPlay(db, tr, { plays: 1, seconds: tr.durationSec ?? 0 }, r.at);
    }
    db.insert(t.meta).values({ key: SEEDED, value: '1' }).run();
    db.run(sql`COMMIT`);
  } catch (e) {
    db.run(sql`ROLLBACK`);
    throw e;
  }
}

// ---- queries ----

export type Counted = { track: Track; plays: number; skips: number; lastDay: number };

const n = sql<number>`sum(${t.playDays.plays})`;
const sk = sql<number>`sum(${t.playDays.skips})`;
const last = sql<number>`max(case when ${t.playDays.plays} > 0 then ${t.playDays.day} end)`;

/** Songs grouped over the rows matching `where`, kept by `having`, in `order`. */
function songs(db: Db, q: { where?: SQL; having: SQL; order: SQL[]; limit: number }): Counted[] {
  const rows = db.select({ id: t.playDays.trackId, plays: n, skips: sk, lastDay: last }).from(t.playDays).where(q.where).groupBy(t.playDays.trackId).having(q.having).orderBy(...q.order, asc(t.playDays.trackId)).limit(q.limit).all();
  const meta = getTracks(db, rows.map((r) => r.id));
  return rows.flatMap((r) => (meta.get(r.id) ? [{ track: meta.get(r.id)!, plays: Number(r.plays), skips: Number(r.skips), lastDay: Number(r.lastDay ?? 0) }] : []));
}

const since = (day: number) => sql`${t.playDays.day} > ${day}`;

/** Most played in the last `days` days (today included), ties by most recent. */
export const topSongs = (db: Db, today: number, days: number, limit: number): Counted[] =>
  songs(db, { where: since(today - days), having: sql`${n} > 0`, order: [desc(n), desc(last)], limit });

export type CountedArtist = { id: string; name: string; plays: number; songs: number; artwork: Track['artwork'] };
export function topArtistsPlayed(db: Db, today: number, days: number, limit: number): CountedArtist[] {
  const rows = db
    .select({ id: t.playDays.artistId, plays: n, songs: sql<number>`count(distinct ${t.playDays.trackId})`, sample: sql<string>`max(${t.playDays.trackId})` })
    .from(t.playDays)
    .where(sql`${since(today - days)} and ${t.playDays.artistId} is not null and ${t.playDays.plays} > 0`)
    .groupBy(t.playDays.artistId)
    .orderBy(desc(n), asc(t.playDays.artistId))
    .limit(limit)
    .all();
  const meta = getTracks(db, rows.map((r) => r.sample));
  return rows.flatMap((r) => {
    const tr = meta.get(r.sample);
    const a = tr?.artists.find((x) => x.id === r.id);
    return tr && a && r.id ? [{ id: r.id, name: a.name, plays: Number(r.plays), songs: Number(r.songs), artwork: tr.artwork }] : [];
  });
}

export function secondsListened(db: Db, today: number, days: number): number {
  return Number(db.select({ s: sql<number>`coalesce(sum(${t.playDays.seconds}), 0)` }).from(t.playDays).where(since(today - days)).get()?.s ?? 0);
}

/** Played at least `min` times, but not in the last `quietDays`. */
export const forgottenSongs = (db: Db, today: number, limit: number, min = 5, quietDays = 60): Counted[] =>
  songs(db, { having: sql`${n} >= ${min} and ${last} <= ${today - quietDays}`, order: [desc(n), asc(last)], limit });

/** What is usually played in this part of the day, weekdays and weekends apart, over the last 90 days. */
export const songsForPart = (db: Db, today: number, part: DayPart, weekend: boolean, limit: number): Counted[] =>
  songs(db, {
    where: sql`${since(today - 90)} and ${t.playDays.part} = ${part} and ((${t.playDays.day} + 4) % 7 in (0, 6)) = ${weekend ? 1 : 0}`,
    having: sql`${n} >= 2`,
    order: [desc(n), desc(last)],
    limit,
  });

/** First heard in the last 30 days and played again. Empty until there is older listening to compare with. */
export function newSongs(db: Db, today: number, limit: number): Counted[] {
  const first = db.select({ d: sql<number | null>`min(${t.playDays.day})` }).from(t.playDays).get()?.d;
  if (first == null || first > today - 30) return [];
  return songs(db, { having: sql`min(${t.playDays.day}) > ${today - 30} and ${n} >= 2`, order: [desc(n), desc(last)], limit });
}

/** Skipped at least 5 times and in most plays, over the last 180 days. */
export const skippedSongs = (db: Db, today: number, limit: number): Counted[] =>
  songs(db, { where: since(today - 180), having: sql`${sk} >= 5 and ${sk} * 10 >= (${sk} + ${n}) * 6`, order: [desc(sk)], limit });

/** Ids played in the last `days` days. */
export const playedSince = (db: Db, today: number, days: number): Set<string> =>
  new Set(db.selectDistinct({ id: t.playDays.trackId }).from(t.playDays).where(sql`${since(today - days)} and ${t.playDays.plays} > 0`).all().map((r) => r.id));
