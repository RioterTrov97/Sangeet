import { matchesQuery, trackMatches } from '../library/search';
import type { Track } from '../youtube/models';
import type { DownloadGroup } from './manager';

/** What the Downloads page and Library's Downloads filter show (pure). */
export type DownloadView = 'all' | 'playlists' | 'albums' | 'songs' | 'auto';
export const DOWNLOAD_VIEWS: { key: DownloadView; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'playlists', label: 'Playlists' },
  { key: 'albums', label: 'Albums' },
  { key: 'songs', label: 'Songs' },
  { key: 'auto', label: 'Auto-saved' },
];

export type DownloadsData = {
  /** Every downloaded song, newest first. */
  songs: Track[];
  /** Ids downloaded on their own (not only as part of a playlist or album). */
  singles: ReadonlySet<string>;
  /** Downloaded playlists, albums, Liked Songs and mixes. */
  groups: DownloadGroup[];
  /** Songs saved automatically. */
  auto: Track[];
};
export type DownloadsShown = { groups: DownloadGroup[]; songs: Track[]; auto: Track[] };

/**
 * Without a search, Songs lists only what was downloaded on its own: the rest is inside its playlist or album. A search looks through
 * every downloaded song; a playlist or album also matches by the songs in it.
 */
export function downloadsShown(d: DownloadsData, view: DownloadView, query: string): DownloadsShown {
  const q = query.trim();
  const byId = new Map(d.songs.map((t) => [t.id, t]));
  const inView = (g: DownloadGroup) => view === 'all' || (view === 'albums' ? g.kind === 'album' : view === 'playlists' && g.kind !== 'album');
  const hit = (g: DownloadGroup) => !q || matchesQuery(q, g.name) || (view !== 'all' && g.trackIds.some((id) => byId.has(id) && trackMatches(q, byId.get(id)!)));
  return {
    groups: d.groups.filter((g) => inView(g) && hit(g)),
    songs: view === 'all' || view === 'songs' ? d.songs.filter((t) => (q ? trackMatches(q, t) : d.singles.has(t.id))) : [],
    auto: view === 'all' || view === 'auto' ? d.auto.filter((t) => !q || trackMatches(q, t)) : [],
  };
}

/**
 * What Play and Shuffle in the header start: the songs of what is shown, in that order and each once (playlists and albums song by
 * song, then single songs). Automatically saved songs only when nothing else is shown.
 */
export function downloadsPlayList(d: DownloadsData, shown: DownloadsShown): Track[] {
  const byId = new Map(d.songs.map((t) => [t.id, t]));
  const ids = new Set([...shown.groups.flatMap((g) => g.trackIds), ...shown.songs.map((t) => t.id)]);
  const list = [...ids].flatMap((id) => byId.get(id) ?? []);
  return list.length ? list : shown.auto;
}

/** The filters worth showing: one per kind of download there is (none when there is only one kind). */
export function downloadViews(d: DownloadsData): typeof DOWNLOAD_VIEWS {
  const has = (v: DownloadView) => {
    const s = downloadsShown(d, v, '');
    return s.groups.length + s.songs.length + s.auto.length > 0;
  };
  const some = DOWNLOAD_VIEWS.filter((v) => v.key !== 'all' && has(v.key));
  return some.length > 1 ? [DOWNLOAD_VIEWS[0], ...some] : [];
}
