import { useAuth } from '../auth/store';
import { downloadedCollections, downloadedTracks } from '../downloads/manager';
import { useNet } from '../downloads/net';
import { accountFeed, dedupeInto, filterFeed, findSupermix, homeMixes, itemKey, mergeReleases, quickSongs, ytQuickPicks } from '../home/layout';
import { affinityArtistIds, boostLiked, freshOnly, isPersonalised, latestReleases, mergeArtists, newFromFollowed, pickSeeds, topArtists, type TopArtist } from '../home/personalize';
import { jumpBackIn, parseSource, type SavedPlaces } from '../home/places';
import { withPicture } from '../library/artistPictures';
import { usePins } from '../library/pins';
import { followedArtists, lastPlayedBySource, libraryState } from '../library/store';
import { ON_THIS_DEVICE } from '../local/wording';
import { listMixes } from '../mixes';
import { getHistory, getPlays, mergeHistory } from '../player/history';
import { logWarn } from '../util/log';
import { getJson } from '../util/storage';
import { getArtist, getCharts, getExplore, getUpNext, type Charts, type Explore } from '../youtube/api';
import { pickArtwork } from '../youtube/mappers/common';
import type { Album, Artwork, MusicItem, Playlist, Shelf, Track } from '../youtube/models';
import { deviceRegion } from '../youtube/queries';
import { queryClient } from '../youtube/queryClient';
import type { HomeInput, HomeItem, HomeLink } from './home';
import { count } from './templates';

/**
 * What CarPlay's Home shows, gathered without React: the same stores, cached answers and builders as the phone's Home
 * (`ui/HomeScreen`, `ui/home/usePlaces`, `ui/home/usePersonal`), so both show the same things. Nothing here waits for the
 * network: what is missing or old is fetched in the background, and `onChange` tells when there is more.
 */

const MAX = 12;
const HOUR = 3600_000;
/** After a failed or finished fetch, the same one is not started again for this long. */
const RETRY_MS = 10 * 60_000;
const PLACES_KEY = 'home.places';

const safe = <T>(what: string, fallback: T, fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    logWarn('carplay', `home ${what} unavailable`, e instanceof Error ? e.message : String(e));
    return fallback;
  }
};

const started = new Map<string, number>();

/** The cached answer at once. When it is missing or old, `fetch` runs in the background, one of each at a time. */
function peek<T>(key: unknown[], staleTime: number, queryFn: () => Promise<T>, onChange: () => void): T | undefined {
  const at = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
  if (Date.now() - at > staleTime) {
    background(key.join('/'), async () => {
      await queryClient.fetchQuery({ queryKey: key, queryFn, staleTime });
      onChange();
    });
  }
  return queryClient.getQueryData<T>(key);
}

function background(name: string, run: () => Promise<void>): void {
  if (Date.now() - (started.get(name) ?? -Infinity) < RETRY_MS) return;
  started.set(name, Date.now());
  run().catch((e) => logWarn('carplay', `home: ${name} failed`, e instanceof Error ? e.message : String(e)));
}

/** Newest releases of followed artists; the same cache entries as the phone's `useFollowedReleases`. A few at a time. */
function followedReleases(ids: string[], onChange: () => void): Album[][] {
  const key = (id: string) => ['yt', 'artist-latest', id];
  const old = ids.filter((id) => Date.now() - (queryClient.getQueryState(key(id))?.dataUpdatedAt ?? 0) > 12 * HOUR);
  if (old.length) {
    background(`releases ${old.join(',')}`, async () => {
      for (let i = 0; i < old.length; i += 3) {
        await Promise.allSettled(
          old.slice(i, i + 3).map((id) => queryClient.fetchQuery({ queryKey: key(id), queryFn: async () => latestReleases(await getArtist(id), 2), staleTime: 12 * HOUR })),
        );
      }
      onChange();
    });
  }
  return ids.map((id) => queryClient.getQueryData<Album[]>(key(id)) ?? []);
}

/** A region's page, or the global one when the region has none (as on the phone). */
const regional = <T>(get: (region?: string) => Promise<T>) => {
  const region = deviceRegion();
  return region ? get(region).catch(() => get()) : get();
};

const link = (id: string, title: string, subtitle: string, image: string, ctx: string, open?: string): HomeLink => ({ kind: 'link', id, title, subtitle, image, ctx, open });
const picture = (a: Artwork[] | undefined) => (a?.length ? pickArtwork(a, 300) : undefined) ?? 'music.note.list';

const LIKED = () => link('liked', 'Liked Songs', count(libraryState().liked.length), 'heart.fill', 'liked', 'liked:all');

type Local = ReturnType<typeof libraryState>['playlists'][number];
/** A playlist made in the app. CarPlay knows it as `playlist:local:<id>`. */
const local = (p: Local): Playlist => ({ kind: 'playlist', id: `local:${p.id}`, title: p.name, artwork: p.art[0] ?? [], subtitle: count(p.count) });

const ownItem = (kind: string, id: string): MusicItem | undefined => {
  const { saved, playlists } = libraryState();
  if (kind !== 'local') return saved.find((x) => x.kind === kind && x.id === id);
  const p = playlists.find((x) => x.id === id);
  return p && local(p);
};

const places = () => getJson<SavedPlaces>(PLACES_KEY) ?? {};
const placeItem = (source: string, all = places()): Album | Playlist | undefined => {
  const p = all[source];
  return p && { ...p.item, artwork: p.item.artwork.length ? p.item.artwork : (p.covers?.[0] ?? []) };
};

/** As `useJumpBack` on the phone. */
function jumpBack(listenAgain: MusicItem[]): MusicItem[] {
  const last = safe('last played', {}, lastPlayedBySource);
  const all = places();
  const lookup = (source: string): MusicItem | undefined => {
    const src = parseSource(source)!;
    // CarPlay used to save a playlist made in the app as `playlist:local:<id>`.
    const { kind, id } = src.id.startsWith('local:') ? { kind: 'local', id: src.id.slice(6) } : src;
    const own = ownItem(kind, id) ?? placeItem(source, all);
    if (own || kind !== 'album') return own;
    const t = getHistory().find((x) => x.album?.id === id);
    return t && { kind: 'album', id, title: t.album!.name, artists: t.artists, artwork: t.artwork };
  };
  const wide = listenAgain.filter((i) => i.kind === 'album' || i.kind === 'playlist');
  const rest = listenAgain.filter((i) => i.kind === 'track' || i.kind === 'artist');
  const main = jumpBackIn(last, lookup, wide, itemKey, MAX);
  return main.length >= 3 ? main : [...main, ...rest.slice(0, MAX - main.length)];
}

/** As `usePinned` on the phone. */
function pinned(): { title: string; items: HomeItem[] } {
  const { saved, savedAt, playlists } = libraryState();
  const special: Record<string, () => HomeItem> = {
    liked: LIKED,
    downloads: () => link('downloads', 'Downloads', count(downloadedTracks().length), 'arrow.down.circle.fill', 'downloads', 'downloads:all'),
    device: () => link('device', ON_THIS_DEVICE, 'Songs', 'iphone', 'device'),
  };
  const pins = usePins.getState().keys.flatMap((k): HomeItem[] => {
    if (special[k]) return [special[k]()];
    const own = k.startsWith('local-') ? ownItem('local', k.slice(6)) : saved.find((x) => itemKey(x) === k);
    return own ? [own] : [];
  });
  if (pins.length) return { title: 'Pinned', items: pins };
  const lists = [
    ...playlists.map((p) => ({ item: local(p), at: p.updatedAt })),
    ...saved.filter((x): x is Playlist => x.kind === 'playlist').map((item) => ({ item, at: savedAt[itemKey(item)] ?? 0 })),
  ];
  return { title: 'Your playlists', items: lists.sort((a, b) => b.at - a.at).slice(0, MAX).map((x) => x.item) };
}

/** As `useReadyOffline`: only while songs cost mobile data, or there is no connection at all. */
function readyOffline(): HomeItem[] {
  const net = useNet.getState();
  if (net.connected && net.wifi && !net.forcedOffline) return [];
  const tracks = new Map(downloadedTracks().map((t) => [t.id, t]));
  return downloadedCollections()
    .slice(0, MAX)
    .map((g) => {
      if (g.kind === 'liked') return { ...LIKED(), id: 'offline-liked', subtitle: count(g.trackIds.length), ctx: `dg:${g.kind}:${g.id}`, open: `dgroup:${g.kind}:${g.id}` };
      const src = parseSource(g.id);
      const own = src?.kind === 'local' ? ownItem('local', src.id) : (ownItem(g.kind, g.id) ?? placeItem(`${g.kind}:${g.id}`));
      const cover = own?.artwork.length ? own.artwork : g.trackIds.map((id) => tracks.get(id)?.artwork).find((a) => a?.length);
      return link(`offline-${g.kind}-${g.id}`, g.name, count(g.trackIds.length), picture(cover), `dg:${g.kind}:${g.id}`, `dgroup:${g.kind}:${g.id}`);
    });
}

const ARTIST_MIXES = 6;
const artistMix = (a: TopArtist): HomeLink => link(`artistmix-${a.id}`, `${a.name} Mix`, 'Artist radio', picture(a.topTrack.artwork), `artistmix:${a.id}`);

const played = () => safe('plays', [], () => getPlays(30));
const top = (plays = played()) => topArtists(plays, Date.now(), 10);

/** The song an artist's mix starts from; the queue goes on with songs like it. */
export const artistMixSeed = (artistId: string): { track: Track; name: string } | undefined => {
  const a = top().find((x) => x.id === artistId);
  return a && { track: a.topTrack, name: `${a.name} Mix` };
};

/** Songs that open Home, kept while the car is connected so a fresh feed does not swap the cards under a finger. */
let held: { signedIn: boolean; quick: HomeInput['quick'] } | undefined;
export const releaseQuick = (): void => {
  held = undefined;
};
export const heldQuick = (): Track[] => held?.quick.tracks ?? [];

export function homeInput(feed: Shelf[] | undefined, onChange: () => void): HomeInput {
  const signedIn = useAuth.getState().status === 'signedIn';
  const plays = played();
  const personalised = isPersonalised(plays);
  const artists = top(plays);
  const followed = followedArtists();
  const liked = affinityArtistIds(libraryState().liked, artists, followed);
  const recent = getHistory().slice(0, 20);

  // More of the feed when the phone has loaded it. CarPlay does not ask for it: 12 sections are full without.
  const more = queryClient.getQueryData<{ pages: { items: Shelf[] }[] }>(['yt', 'inf-home-more'])?.pages.flatMap((p) => p.items) ?? [];
  const full = feed ? [...feed, ...more.filter((m) => !feed.some((f) => f.title === m.title))] : [];
  const account = signedIn ? accountFeed(full) : undefined;
  const supermix = signedIn ? findSupermix(full) : undefined;

  const region = deviceRegion() ?? 'auto';
  const explore = signedIn ? undefined : peek<Explore>(['yt', 'explore', 'v2', region], 6 * HOUR, () => regional(getExplore), onChange);
  const charts = signedIn || personalised ? undefined : peek<Charts>(['yt', 'charts', region], 6 * HOUR, () => regional(getCharts), onChange);

  if (held?.signedIn !== signedIn || !held?.quick.tracks.length) {
    const remote = signedIn ? queryClient.getQueryData<Track[]>(['yt', 'history']) : undefined;
    const quick = quickSongs({
      yt: ytQuickPicks(feed),
      popular: [...(explore?.topSongs ?? []), ...(explore?.videos ?? [])],
      recent: remote?.length ? mergeHistory(recent, remote, 20) : recent,
      top: artists.map((a) => a.topTrack),
      followed: signedIn ? [] : followed.slice(0, 6).flatMap((a) => queryClient.getQueryData<Track[]>(['yt', 'artist-songs', a.id]) ?? []),
      signedIn,
      personalised,
    });
    held = { signedIn, quick };
  }
  const { quick } = held;
  const exclude = new Set(quick.tracks.map(itemKey));

  const bigArtist = !supermix && personalised ? artists[0] : undefined;
  const mixes = homeMixes(safe('mixes', [], listMixes)).map((m) => link(`mix-${m.id}`, m.title, m.subtitle, picture(m.artwork), `mix:${m.id}`, `mix:${m.id}`));
  const made: HomeItem[] = [
    ...(supermix ? [{ ...supermix, title: 'Your Supermix', author: undefined, subtitle: 'Made by YouTube Music' }] : bigArtist ? [artistMix(bigArtist)] : []),
    ...mixes,
    ...(account?.mixes ?? []),
    ...artists.filter((a) => a.id !== bigArtist?.id).slice(0, ARTIST_MIXES).map(artistMix),
  ];

  const seed = !signedIn && personalised ? pickSeeds(plays, Date.now(), 2)[0] : undefined;
  const because = seed && peek<Track[]>(['yt', 'because', seed.id], 3 * HOUR, () => getUpNext(seed.id), onChange);
  const releases = followedReleases(followed.slice(0, signedIn ? 16 : 8).map((a) => a.id), onChange);
  const albums = explore?.newAlbums?.length || explore?.newSingles?.length ? (explore.newAlbums ?? []) : (explore?.newReleases ?? []).filter((i): i is Album => i.kind === 'album');

  return {
    signedIn,
    personalised,
    followed: followed.length > 0,
    quick,
    jump: jumpBack(account?.listenAgain ?? []),
    pinned: pinned(),
    made,
    because: seed && because ? { title: `Because you like ${seed.title}`, items: dedupeInto(freshOnly(because, seed.id, recent), new Set(exclude), { min: 4 }) } : undefined,
    followedNew: dedupeInto(newFromFollowed(releases, new Date().getFullYear() - 1), new Set(exclude), { min: 2 }),
    offline: safe('downloads', [], readyOffline),
    artists: mergeArtists(followed, artists).slice(0, MAX).map(withPicture),
    newReleases: mergeReleases(boostLiked(albums, liked, 3), boostLiked(explore?.newSingles ?? [], liked, 3)),
    charts: charts?.playlists ?? [],
    feed: account ? account.shelves : filterFeed(full, new Set(exclude), ['Quick picks']),
  };
}
