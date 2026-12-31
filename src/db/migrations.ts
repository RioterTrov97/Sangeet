import { sql } from 'drizzle-orm';

import type { Db } from './types';

/**
 * Ordered, append-only schema migrations. The applied count is stored in `PRAGMA user_version`, so running them is
 * idempotent. Each entry is a list of statements run in one transaction. Never edit an entry that has shipped.
 */
export const MIGRATIONS: string[][] = [
  [
    `CREATE TABLE tracks (id TEXT PRIMARY KEY NOT NULL, json TEXT NOT NULL, updated_at INTEGER NOT NULL)`,
    `CREATE TABLE liked (track_id TEXT PRIMARY KEY NOT NULL, liked_at INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'local')`,
    `CREATE TABLE saved_collections (kind TEXT NOT NULL, id TEXT NOT NULL, json TEXT NOT NULL, saved_at INTEGER NOT NULL, source TEXT NOT NULL DEFAULT 'local', PRIMARY KEY (kind, id))`,
    `CREATE TABLE local_playlists (id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
    `CREATE TABLE local_playlist_tracks (playlist_id TEXT NOT NULL, track_id TEXT NOT NULL, position INTEGER NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (playlist_id, track_id))`,
    `CREATE INDEX lpt_order ON local_playlist_tracks (playlist_id, position)`,
    `CREATE TABLE history (id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL, track_id TEXT NOT NULL, played_at INTEGER NOT NULL, source TEXT)`,
    `CREATE INDEX history_played ON history (played_at)`,
    `CREATE TABLE downloads (track_id TEXT PRIMARY KEY NOT NULL, state TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0, total_bytes INTEGER NOT NULL DEFAULT 0, path TEXT, quality TEXT NOT NULL DEFAULT 'normal', error TEXT, attempts INTEGER NOT NULL DEFAULT 0, pinned INTEGER NOT NULL DEFAULT 1, group_kind TEXT, group_id TEXT, group_name TEXT, last_played_at INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)`,
    `CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)`,
  ],
  // What was really listened to, for Your Mixes: one row per song, local day and part of the day (see db/plays.ts).
  [
    `CREATE TABLE play_days (day INTEGER NOT NULL, part INTEGER NOT NULL, track_id TEXT NOT NULL, artist_id TEXT, plays INTEGER NOT NULL DEFAULT 0, skips INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, part, track_id)) WITHOUT ROWID`,
  ],
  // Every playlist, album or mix a downloaded song was asked for with ('single' = on its own). Fills it from the one group per song kept so far.
  [
    `CREATE TABLE download_groups (kind TEXT NOT NULL, id TEXT NOT NULL, track_id TEXT NOT NULL, name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (kind, id, track_id))`,
    `CREATE INDEX download_groups_track ON download_groups (track_id)`,
    `INSERT INTO download_groups (kind, id, track_id, name, position) SELECT group_kind, group_id, track_id, coalesce(group_name, 'Downloaded'), 0 FROM downloads WHERE group_kind IS NOT NULL AND group_id IS NOT NULL`,
    `INSERT INTO download_groups (kind, id, track_id, name, position) SELECT 'single', 'single', track_id, '', 0 FROM downloads WHERE group_kind IS NULL OR group_id IS NULL`,
  ],
];

export function migrate(db: Db, migrations = MIGRATIONS): number {
  const current = Number((db.get(sql`PRAGMA user_version`) as { user_version: number } | undefined)?.user_version ?? 0);
  for (let v = current; v < migrations.length; v++) {
    db.run(sql.raw('BEGIN'));
    try {
      for (const stmt of migrations[v]) db.run(sql.raw(stmt));
      db.run(sql.raw(`PRAGMA user_version = ${v + 1}`));
      db.run(sql.raw('COMMIT'));
    } catch (e) {
      db.run(sql.raw('ROLLBACK'));
      throw e;
    }
  }
  return migrations.length;
}
