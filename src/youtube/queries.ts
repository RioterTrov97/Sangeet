import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from '../auth/store';
import { logWarn } from '../util/log';
import { queryClient } from './queryClient';
import { contentLocale } from './contentLocale';
import { homeCache } from './homeCache';
import { latestReleases } from '../home/personalize';
import { moodSongs } from '../home/discover';
import { FALLBACK_MOODS, getAlbum, getCharts, getExplore, homeMorePage, getUpNext, regionFromLocale, getArtist, getHome, getMoodPage, getMoods, getRecap, getRecapTracks, getYtHistory, getPlaylist, getSearchSuggestions, search, searchAll } from './api';
import type { Album, Artist, MusicItem, Page, SearchType, Shelf, Track } from './models';

/** Flattens a lazily-paged result into useInfiniteQuery plumbing. */
function pagedOptions<T>(key: unknown[], first: () => Promise<Page<T>>, enabled = true) {
  return {
    queryKey: ['yt', ...key],
    enabled,
    initialPageParam: undefined as (() => Promise<Page<T>>) | undefined,
    queryFn: ({ pageParam }: { pageParam: (() => Promise<Page<T>>) | undefined }) => (pageParam ? pageParam() : first()),
    getNextPageParam: (last: Page<T>) => last.next,
  };
}

export const useSearchSuggestions = (q: string) =>
  useQuery({
    queryKey: ['yt', 'suggest', q],
    queryFn: () => getSearchSuggestions(q),
    enabled: q.trim().length > 0,
    staleTime: 60 * 60_000,
    placeholderData: keepPreviousData,
  });

export const useSearchAll = (q: string) =>
  useQuery({ queryKey: ['yt', 'search-all', q], queryFn: () => searchAll(q), enabled: q.trim().length > 0 });

export function useSearchType(q: string, type: SearchType) {
  const r = useInfiniteQuery(pagedOptions<MusicItem>(['inf-search', type, q], () => search(q, type), q.trim().length > 0));
  return { ...r, items: r.data?.pages.flatMap((p) => p.items) ?? [] };
}

export const useAlbum = (id: string) => useQuery({ queryKey: ['yt', 'album', id], queryFn: () => getAlbum(id), staleTime: 3600_000 });
export const artistQuery = (id: string) => ({ queryKey: ['yt', 'artist', id] as const, queryFn: () => getArtist(id), staleTime: 3600_000 });
export const useArtist = (id: string) => useQuery(artistQuery(id));
export const useHome = () => useQuery({ queryKey: ['yt', 'home'], queryFn: getHome, ...homeCache() });

/** Playlist header + paged tracks. */
export function usePlaylist(id: string) {
  const r = useInfiniteQuery({
    queryKey: ['yt', 'inf-playlist', id],
    initialPageParam: undefined as (() => Promise<Page<Track>>) | undefined,
    queryFn: async ({ pageParam }) => {
      if (pageParam) return { page: await pageParam(), header: undefined };
      const p = await getPlaylist(id);
      return { page: p.tracks, header: p };
    },
    getNextPageParam: (last) => last.page.next,
  });
  const header = r.data?.pages[0]?.header;
  return { ...r, playlist: header?.playlist, description: header?.description, countText: header?.countText, tracks: r.data?.pages.flatMap((p) => p.page.items) ?? [] };
}

/** Real tiles from the Moods & genres page; if the fetch fails (logged once with the reason) the static params-carrying fallback is shown, uncached. */
export function useMoods(enabled = true) {
  const r = useQuery({ queryKey: ['yt', 'moods', 'v2'], queryFn: getMoods, staleTime: 24 * 3600_000, enabled, ...homeCache(), ...(Platform.isTV ? { staleTime: 24 * 3600_000 } : {}) });
  const failed = r.isError;
  const reason = r.error instanceof Error ? r.error.message : String(r.error);
  useEffect(() => {
    if (failed) logWarn('api', `getMoods failed, using built-in mood list: ${reason}`);
  }, [failed, reason]);
  return { ...r, data: r.data ?? FALLBACK_MOODS };
}

/** `fetch: false` only reads what is already cached (used by TV mood tiles until one is focused). */
/** One mood / genre page (shared by the Mood screen and the Search tiles' picture loader, so a fetched page opens instantly). */
export const moodPageQuery = (params: string) => ({ queryKey: ['yt', 'mood', params] as const, queryFn: () => getMoodPage(params), staleTime: 6 * 3600_000 });
export const useMoodPage = (params: string | undefined, fetch = true) => useQuery({ ...moodPageQuery(params ?? ''), enabled: !!params && fetch });

/** The region used for region-specific pages: the content-region setting when one is chosen, else the device's. */
export const deviceRegion = () => {
  const chosen = contentLocale().region;
  if (chosen) return chosen;
  try {
    return regionFromLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return undefined;
  }
};

/** Trending / new releases / new music videos for the device region, falling back to the global (IP-based) page. Cached ~6h. */
export const useExplore = () => {
  const region = deviceRegion();
  return useQuery({
    queryKey: ['yt', 'explore', 'v2', region ?? 'auto'],
    queryFn: async () => {
      if (!region) return getExplore();
      try {
        return await getExplore(region);
      } catch (e) {
        logWarn('api', `explore for region ${region} failed, using global: ${e instanceof Error ? e.message : e}`);
        return getExplore();
      }
    },
    staleTime: 6 * 3600_000,
    ...homeCache(),
  });
};

/** Radio / "up next" list for a seed track, for the "Because you listened to" shelves. */
export const useBecause = (seedId: string | undefined) =>
  useQuery({ queryKey: ['yt', 'because', seedId], queryFn: () => getUpNext(seedId!), enabled: !!seedId, staleTime: 3 * 3600_000, ...homeCache() });

/** Top artists + chart playlists for the device region (falls back to the global page). Cached ~6h. */
export const useCharts = (enabled = true) => {
  const region = deviceRegion();
  return useQuery({
    enabled,
    queryKey: ['yt', 'charts', region ?? 'auto'],
    queryFn: async () => {
      if (!region) return getCharts();
      try {
        return await getCharts(region);
      } catch (e) {
        logWarn('api', `charts for region ${region} failed, using global: ${e instanceof Error ? e.message : e}`);
        return getCharts();
      }
    },
    staleTime: 6 * 3600_000,
    ...homeCache(),
  });
};

/** Songs for a mood button on Home, once its page (`shelves`) is loaded: usually one extra request for the page's first playlist. */
export const useMoodSongs = (params: string | undefined, shelves: Shelf[] | undefined) =>
  useQuery({
    queryKey: ['yt', 'mood-songs', params],
    queryFn: () => moodSongs(shelves!, async (id) => (await getPlaylist(id)).tracks.items),
    enabled: !!params && !!shelves,
    staleTime: 6 * 3600_000,
  });

/** A few top songs of each artist (the artist page data, cached ~12h), for Home's Quick picks without an account. */
export function useArtistSongs(artists: Artist[], per = 5): Track[] {
  return useQueries({
    queries: artists.map((a) => ({
      queryKey: ['yt', 'artist-songs', a.id],
      queryFn: async () => (await queryClient.fetchQuery({ queryKey: ['yt', 'artist', a.id], queryFn: () => getArtist(a.id), staleTime: 3600_000 })).topSongs.slice(0, per),
      staleTime: 12 * 3600_000,
      retry: false,
    })),
    combine: interleaveSongs,
  });
}
/** One song per artist in turn. Module-level so `useQueries` keeps the result stable between renders. */
function interleaveSongs(results: { data?: Track[] }[]): Track[] {
  const lists = results.map((r) => r.data ?? []);
  const out: Track[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}

/** YT Music Home continuation (infinite scroll). Not persisted; anonymous sessions may return nothing, which just ends the list. */
export function useHomeMore(enabled: boolean) {
  const r = useInfiniteQuery({ ...pagedOptions<Shelf>(['inf-home-more'], () => homeMorePage(), enabled), retry: false, staleTime: 30 * 60_000, ...homeCache() });
  return { ...r, shelves: r.data?.pages.flatMap((p) => p.items) ?? [] };
}

/** Latest releases of each followed artist (artist page data, cached ~12h per artist). */
export function useFollowedReleases(artists: Artist[], max = 8): { releases: Album[][]; loading: boolean } {
  const list = artists.slice(0, max);
  const results = useQueries({
    queries: list.map((a) => ({
      queryKey: ['yt', 'artist-latest', a.id],
      queryFn: async () => latestReleases(await getArtist(a.id), 2),
      staleTime: 12 * 3600_000,
      retry: false,
      ...homeCache(),
    })),
  });
  return { releases: results.map((r) => r.data ?? []), loading: results.some((r) => r.isLoading) };
}

/** The account's play history across devices (signed in only). */
export const useYtHistory = () => {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const r = useQuery({ queryKey: ['yt', 'history'], queryFn: getYtHistory, staleTime: 5 * 60_000, enabled: signedIn });
  // Back from the background: pick up plays from other devices (a fresh result within staleTime is kept).
  useEffect(() => {
    if (!signedIn) return;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void queryClient.invalidateQueries({ queryKey: ['yt', 'history'], refetchType: 'active' });
    });
    return () => sub.remove();
  }, [signedIn]);
  return r;
};

export const useRecap = () => {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  return useQuery({ queryKey: ['yt', 'recap'], queryFn: getRecap, staleTime: 60 * 60_000, enabled: signedIn });
};

export { getRecapTracks };
