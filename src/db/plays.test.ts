import type { Track } from '../youtube/models';
import * as p from './plays';
import * as r from './repo';
import { memoryDb } from './testDb';

const DAY = 86_400_000;
/** Wednesday 2026-06-17, 09:00 local. */
const NOW = new Date(2026, 5, 17, 9).getTime();
const today = p.dayOf(NOW);
const tr = (id: string, artist = 'A'): Track => ({ kind: 'track', id, title: id, artists: [{ id: artist, name: `Name ${artist}` }], artwork: [], durationSec: 100 });
const ids = (l: p.Counted[]) => l.map((x) => x.track.id);
const add = (db: ReturnType<typeof memoryDb>, id: string, daysAgo: number, plays: number, skips = 0, artist = 'A') => p.addPlay(db, tr(id, artist), { plays, skips, seconds: plays * 100 }, NOW - daysAgo * DAY);

it('knows days, parts of the day and weekends in local time', () => {
  expect(p.dayOf(new Date(2026, 5, 17, 0, 1).getTime())).toBe(today);
  expect(p.dayOf(new Date(2026, 5, 17, 23, 59).getTime())).toBe(today);
  expect([3, 9, 13, 20].map((h) => p.partOf(new Date(2026, 5, 17, h).getTime()))).toEqual([0, 1, 2, 3]);
  expect(p.isWeekendDay(today)).toBe(false);
  expect(p.isWeekendDay(p.dayOf(new Date(2026, 5, 20).getTime()))).toBe(true);
  expect(p.isWeekendDay(p.dayOf(new Date(2026, 5, 21).getTime()))).toBe(true);
});

it('ranks songs and artists within the window and adds up the time', () => {
  const db = memoryDb();
  add(db, 'a', 0, 2);
  add(db, 'a', 1, 1);
  add(db, 'b', 0, 4, 0, 'B');
  add(db, 'old', 20, 9);
  add(db, 'skippedOnly', 0, 0, 3);
  expect(p.topSongs(db, today, 7, 10).map((x) => [x.track.id, x.plays])).toEqual([['b', 4], ['a', 3]]);
  expect(ids(p.topSongs(db, today, 30, 10))[0]).toBe('old');
  expect(p.topArtistsPlayed(db, today, 30, 10)).toMatchObject([{ id: 'A', plays: 12, songs: 2 }, { id: 'B', plays: 4, songs: 1, name: 'Name B' }]);
  expect(p.secondsListened(db, today, 7)).toBe(700);
});

it('forgotten: played a lot, quiet for two months; a recent skip does not bring it back', () => {
  const db = memoryDb();
  add(db, 'gone', 90, 6);
  add(db, 'gone', 1, 0, 1);
  add(db, 'recent', 90, 6);
  add(db, 'recent', 3, 1);
  add(db, 'rare', 90, 2);
  expect(ids(p.forgottenSongs(db, today, 10))).toEqual(['gone']);
});

it('part of the day keeps weekdays and weekends apart', () => {
  const db = memoryDb();
  add(db, 'weekday', 1, 3);
  add(db, 'weekend', 3, 3); // Sunday
  p.addPlay(db, tr('night'), { plays: 5 }, new Date(2026, 5, 16, 23).getTime());
  expect(ids(p.songsForPart(db, today, 1, false, 10))).toEqual(['weekday']);
  expect(ids(p.songsForPart(db, today, 1, true, 10))).toEqual(['weekend']);
});

it('new songs need older listening to compare with', () => {
  const db = memoryDb();
  add(db, 'fresh', 5, 3);
  expect(p.newSongs(db, today, 10)).toEqual([]);
  add(db, 'old', 60, 1);
  add(db, 'old', 2, 4);
  add(db, 'once', 4, 1);
  expect(ids(p.newSongs(db, today, 10))).toEqual(['fresh']);
});

it('skipped: at least five skips and most of the time', () => {
  const db = memoryDb();
  add(db, 'bad', 2, 1, 6);
  add(db, 'mixed', 2, 9, 6);
  add(db, 'few', 2, 0, 3);
  expect(ids(p.skippedSongs(db, today, 10))).toEqual(['bad']);
});

it('drops days older than a year and clears', () => {
  const db = memoryDb();
  add(db, 'x', 400, 1);
  add(db, 'y', 300, 1);
  p.prunePlays(db, NOW);
  expect(ids(p.topSongs(db, today, 500, 10))).toEqual(['y']);
  expect(p.playedSince(db, today, 365)).toEqual(new Set(['y']));
  p.clearPlays(db);
  expect(p.topSongs(db, today, 500, 10)).toEqual([]);
});

it('starts from the play history, once', () => {
  const db = memoryDb();
  r.addHistory(db, tr('h'), 's', NOW - DAY);
  r.addHistory(db, tr('h'), 's', NOW);
  p.seedPlays(db);
  p.seedPlays(db);
  expect(p.topSongs(db, today, 7, 10)).toMatchObject([{ plays: 2 }]);
  p.clearPlays(db);
  p.seedPlays(db);
  expect(p.topSongs(db, today, 7, 10)).toEqual([]);
});
