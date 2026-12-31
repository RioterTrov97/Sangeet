import { useEffect, useMemo, useState } from 'react';

import { useAuth } from '../../auth/store';
import { downloadedCollections, downloadedTracks, useDownloads } from '../../downloads/manager';
import { useNet } from '../../downloads/net';
import { addPlace, jumpBackIn, parseSource, placeOf, type SavedPlaces } from '../../home/places';
import { usePins } from '../../library/pins';
import { lastPlayedBySource, useLibraryStore, type LibraryState } from '../../library/store';
import { getHistory, onHistoryChange } from '../../player/history';
import { playerState, usePlayerStore, type PlayerStoreState } from '../../player/store';
import { getJson, setJson, storage } from '../../util/storage';
import type { Album, AlbumPage, Artwork, MusicItem, Playlist, PlaylistPage } from '../../youtube/models';
import { queryClient } from '../../youtube/queryClient';
import { entryKey, type Entry } from '../actions';
import { openDownloadGroup, songCount } from '../DownloadRows';

/** One card on Home that stands for a place to play from. */
export type Place = { entry: Entry | { kind: 'mix'; id: string; title: string }; /** 2x2 cover for a playlist without its own. */ covers?: Artwork[][]; /** Replaces the usual caption. */ sub?: string; /** Opens this instead of the entry's own page. */ open?: () => void };
export const placeKey = ({ entry: e }: Place): string => (e.kind === 'mix' ? `mix-${e.id}` : entryKey(e));

const KEY = 'home.places';
const MAX = 12;
const readPlaces = () => getJson<SavedPlaces>(KEY) ?? {};

/** The album / playlist itself when its page was opened this session. */
function loadedItem(source: string): Album | Playlist | undefined {
  const src = parseSource(source);
  if (src?.kind === 'album') return queryClient.getQueryData<AlbumPage>(['yt', 'album', src.id])?.album;
  if (src?.kind === 'playlist') return queryClient.getQueryData<{ pages: { header?: PlaylistPage }[] }>(['yt', 'inf-playlist', src.id])?.pages[0]?.header?.playlist;
  return undefined;
}

function note(s: PlayerStoreState): void {
  if (!s.source) return;
  const places = readPlaces();
  const known = loadedItem(s.source) ?? (places[s.source]?.item.artwork.length ? places[s.source].item : undefined);
  const place = placeOf(s.source, s.sourceName, s.queue, Date.now(), known);
  if (place) setJson(KEY, addPlace(places, s.source, place));
}

/** Keeps the name and cover of every album / playlist that is played, for Jump back in. Mounted once, by Home. */
export function useRememberPlaces(): void {
  useEffect(() => {
    note(playerState());
    const offPlayer = usePlayerStore.subscribe((s, prev) => {
      if (s.source !== prev.source || s.sourceName !== prev.sourceName) note(s);
    });
    // The account's playlists must not linger on Home after signing out.
    const offAuth = useAuth.subscribe((s, prev) => {
      if (s.status === 'anon' && (prev.status === 'signedIn' || prev.status === 'expired')) storage.remove(KEY);
    });
    return () => {
      offPlayer();
      offAuth();
    };
  }, []);
}

type Library = Pick<LibraryState, 'saved' | 'playlists'>;

/** A library entry for `kind` + `id`, if the library has it. */
function fromLibrary({ saved, playlists }: Library, kind: string, id: string): Entry | undefined {
  if (kind !== 'local') return saved.find((x) => x.kind === kind && x.id === id);
  const pl = playlists.find((p) => p.id === id);
  return pl && { kind: 'local', pl };
}

const safeLastPlayed = (): Record<string, number> => {
  try {
    return lastPlayedBySource();
  } catch {
    return {}; // history unavailable: the section hides
  }
};

/** Albums and playlists last played here, then YouTube's Listen again (its songs only when little else is known). */
export function useJumpBack(listenAgain: MusicItem[]): Place[] {
  const saved = useLibraryStore((s) => s.saved);
  const playlists = useLibraryStore((s) => s.playlists);
  const [last, setLast] = useState(safeLastPlayed);
  useEffect(() => onHistoryChange(() => setLast(safeLastPlayed())), []);
  return useMemo(() => {
    if (!Object.keys(last).length && !listenAgain.length) return [];
    const places = readPlaces();
    const history = Object.keys(last).length ? getHistory() : [];
    const lookup = (source: string): Place | undefined => {
      const { kind, id } = parseSource(source)!;
      const own = fromLibrary({ saved, playlists }, kind, id);
      if (own) return { entry: own };
      const kept = places[source];
      if (kept) return { entry: kept.item, covers: kept.covers };
      const played = kind === 'album' ? history.find((t) => t.album?.id === id) : undefined;
      return played && { entry: { kind: 'album', id, title: played.album!.name, artists: played.artists, artwork: played.artwork } };
    };
    const wide = listenAgain.filter((i) => i.kind === 'album' || i.kind === 'playlist');
    const rest = listenAgain.filter((i) => i.kind === 'track' || i.kind === 'artist');
    const main = jumpBackIn(last, lookup, wide.map((entry) => ({ entry })), placeKey, MAX);
    return main.length >= 3 ? main : [...main, ...rest.slice(0, MAX - main.length).map((entry) => ({ entry }))];
  }, [last, listenAgain, saved, playlists]);
}

/** What the user pinned in the Library; without pins, their playlists (newest first). */
export function usePinned(): { pinned: boolean; places: Place[] } {
  const keys = usePins((s) => s.keys);
  const saved = useLibraryStore((s) => s.saved);
  const savedAt = useLibraryStore((s) => s.savedAt);
  const playlists = useLibraryStore((s) => s.playlists);
  return useMemo(() => {
    const local = playlists.map((pl): Entry => ({ kind: 'local', pl }));
    const all: Entry[] = [...saved, ...local, { kind: 'liked' }, { kind: 'downloads' }, { kind: 'device' }];
    const byKey = new Map(all.map((e) => [entryKey(e), e]));
    const pins = keys.map((k) => byKey.get(k)).filter((e): e is Entry => !!e);
    if (pins.length) return { pinned: true, places: pins.map((entry) => ({ entry })) };
    const at = (e: Entry) => (e.kind === 'local' ? e.pl.updatedAt : (savedAt[entryKey(e)] ?? 0));
    const lists = [...local, ...saved.filter((x) => x.kind === 'playlist')].sort((a, b) => at(b) - at(a));
    return { pinned: false, places: lists.slice(0, MAX).map((entry) => ({ entry })) };
  }, [keys, saved, savedAt, playlists]);
}

/** Downloaded playlists, albums, Liked Songs and mixes, only while on mobile data (on Wi-Fi streaming costs nothing). They open with just the songs on this device. */
export function useReadyOffline(): Place[] {
  const mobile = useNet((s) => s.connected && !s.wifi);
  const rev = useDownloads((s) => s.rev);
  const saved = useLibraryStore((s) => s.saved);
  const playlists = useLibraryStore((s) => s.playlists);
  return useMemo(() => {
    const groups = mobile ? downloadedCollections().slice(0, MAX) : [];
    if (!groups.length) return [];
    const places = readPlaces();
    const tracks = new Map(downloadedTracks().map((t) => [t.id, t]));
    return groups.map((g): Place => {
      const rest = { sub: songCount(g.trackIds.length), open: () => openDownloadGroup(g) };
      if (g.kind === 'liked') return { entry: { kind: 'liked' }, ...rest };
      if (g.kind === 'mix') return { entry: { kind: 'mix', id: g.id, title: g.name }, ...rest };
      const src = parseSource(g.id);
      const own = src?.kind === 'local' ? fromLibrary({ saved, playlists }, 'local', src.id) : fromLibrary({ saved, playlists }, g.kind, g.id);
      const known = own ?? places[`${g.kind}:${g.id}`]?.item;
      if (known && (known.kind === 'local' || ('artwork' in known && known.artwork.length))) return { entry: known, ...rest };
      // Not in the library any more, or never was: the covers of its songs stand in.
      const art = g.trackIds.flatMap((id) => tracks.get(id)?.artwork.slice(-1) ?? []);
      if (g.kind === 'album') return { entry: { kind: 'album', id: g.id, title: g.name, artists: [], artwork: art.slice(0, 1) }, ...rest };
      return { entry: { kind: 'playlist', id: g.id, title: g.name, artwork: [] }, covers: art.slice(0, 4).map((a) => [a]), ...rest };
    });
    // `rev` is the downloads store's change counter; the groups are read from it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobile, rev, saved, playlists]);
}
