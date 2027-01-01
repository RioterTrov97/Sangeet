import { Platform } from 'react-native';
import { CarPlayHelper, TrackPlayer, type CarPlayListTemplate } from 'react-native-nitro-player';
import { callbackManager } from 'react-native-nitro-player/src/hooks/callbackManager';

import { carPlaySearch, type CarScreen } from '../../modules/carplay-search';
import SiriMedia from '../../modules/siri-media';
import { useAuth } from '../auth/store';
import { autoCachedTracks, savedArtworkUrl, useAutoCache } from '../downloads/autoCache';
import { downloadedCollections, downloadedGroups, downloadedTracks, useDownloads } from '../downloads/manager';
import { isOffline, onBackOnline, onNetChange } from '../downloads/net';
import { offlineSongs } from '../downloads/offline';
import { localTracks } from '../local';
import { artistPicture, saveArtistPicture } from '../library/artistPictures';
import { libraryItems } from '../library/items';
import { lookupLyrics } from '../lyrics';
import { useLyricsOffsets } from '../lyrics/settings';
import { usePins } from '../library/pins';
import { libraryState, localPlaylistTracks, useLibraryStore } from '../library/store';
import { listMixes, mixInfo, mixTracks } from '../mixes';
import { getHistory, onHistoryChange } from '../player/history';
import { prefetch } from '../player/proxy';
import { playTracksLocal as playTracks, resumePlayback, savedTrack, seekTo, togglePlay } from '../player/queue';
import { playerState, usePlayerStore } from '../player/store';
import { addRecent } from '../search/recent';
import { paletteFor } from '../ui/palette/extract';
import { usePaletteStore } from '../ui/palette/store';
import { getJson, setJson, storage } from '../util/storage';
import { log, logWarn } from '../util/log';
import { useVideoStore } from '../video/controller';
import { offsetSec } from '../video/offsets';
import { getAlbum, getArtist, getHome, getPlaylist, search } from '../youtube/api';
import type { Shelf, Track } from '../youtube/models';
import { queryClient, restoreQueryCache } from '../youtube/queryClient';
import {
  buildAlbum,
  buildArtist,
  buildAutoSaved,
  buildDownloads,
  buildHome,
  buildNoKeyboard,
  buildLibrary,
  buildLibraryAlbums,
  buildLibraryArtists,
  buildLibraryPlaylists,
  buildLiked,
  buildOffline,
  buildPlaylist,
  buildRecents,
  buildRoot,
  buildShelf,
  buildSearchFailed,
  buildSearch,
  buildSearchResults,
  count,
  homeCardCount,
  parseOpenId,
  parseRowId,
  quickPicks,
  SEARCH_TAB,
  MAX_RECENT_SEARCHES,
  MAX_ROWS,
  type CarList,
  type DownloadsData,
  type LibraryData,
} from './templates';
import { homeSections, MAX_SECTIONS, type HomeSection } from './home';
import { artistMixSeed, heldQuick, homeInput, releaseQuick } from './homeData';
import { createCarLyrics, LYRICS_BUTTON } from './lyrics';
import { createLyricsButton } from './lyricsButton';
import { createMiniPlayer } from './miniPlayer';
import { createCarSearch } from './search';
import { usesSearchButton } from './searchEntry';
import { createTileColor } from './tileColor';

/**
 * CarPlay wiring. `setupCarPlay()` runs at module scope from `src/boot.ts`, so it also runs when CarPlay launches the
 * app with no phone UI. Tabs are lazy templates: they appear immediately and are filled from the persisted TanStack
 * cache; stale data is refreshed in the background and `CarPlayHelper.reload(id)` redraws the tab when it changed.
 * Overall shape follows Jellify's CarPlay service (MIT): https://github.com/Jellify-Music/App
 */

const HOME_KEY = ['yt', 'home'];
const FETCH_TIMEOUT_MS = 8000;
const STALE_MS = 5 * 60_000;

const withTimeout = <T>(p: Promise<T>, ms = FETCH_TIMEOUT_MS) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

/** First page of a playlist only (paged queries hold closures and are not persisted). */
async function fetchPlaylist(id: string) {
  const p = await getPlaylist(id);
  return { playlist: p.playlist, tracks: p.tracks.items };
}

const fingerprint = (v: unknown) => JSON.stringify(v)?.length ?? 0;
const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Cache first: returns persisted data at once (refreshing it in the background when stale and calling `onChange` if
 * the refreshed data differs). Without cache it waits for the network, bounded by a timeout.
 */
async function cached<T>(key: unknown[], fn: () => Promise<T>, onChange?: () => void): Promise<T> {
  await restoreQueryCache();
  const hit = queryClient.getQueryData<T>(key);
  if (hit !== undefined) {
    const at = queryClient.getQueryState(key)?.dataUpdatedAt ?? 0;
    if (Date.now() - at > STALE_MS) {
      queryClient
        .fetchQuery({ queryKey: key, queryFn: fn, staleTime: 0 })
        .then((fresh) => {
          if (fingerprint(fresh) !== fingerprint(hit)) onChange?.();
        })
        .catch((e) => log('carplay', `background refresh ${key.join('/')} failed: ${msg(e)}`));
    }
    return hit;
  }
  return withTimeout(queryClient.fetchQuery({ queryKey: key, queryFn: fn, staleTime: STALE_MS }));
}

export const homeShelves = (onChange?: () => void) => cached<Shelf[]>(HOME_KEY, getHome, onChange);
export const album = (id: string) => cached(['yt', 'album', id], () => getAlbum(id));
export const artist = (id: string) => cached(['yt', 'artist', id], () => getArtist(id));
export const playlist = (id: string) => cached(['yt', 'cp-playlist', id], () => fetchPlaylist(id));

// ---- search ----

/** Shared with the phone's search screen (src/ui/SearchScreen.tsx) and Android Auto. */
const RECENT_KEY = 'search.recent';
const recentSearches = (): string[] => getJson<string[]>(RECENT_KEY) ?? [];
const canSearch = !!carPlaySearch?.supported;
const canSiri = SiriMedia.entitled === true;
/** iOS 26 and later draw text on cards, and tabs as icons or titles. */
const cards = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 26;

const warnSearch = (e: unknown) => logWarn('carplay', `search: ${msg(e)}`);

const carSearch = createCarSearch({
  resolve: (id, rows) => void carPlaySearch?.resolve(id, rows).catch(warnSearch),
  finishSelect: (id) => void carPlaySearch?.finishSelect(id).catch(warnSearch),
  search: async (q) => (await search(q, 'song')).items.filter((x): x is Track => x.kind === 'track'),
  offlineSongs: () => [...downloadedTracks(), ...localTracks()],
  isOffline,
  remember: (q) => {
    setJson(RECENT_KEY, addRecent(recentSearches(), q));
  },
  play: (t) => playTracks([t], 0, { source: 'search' }),
  showNowPlaying: () => CarPlayHelper.showNowPlaying(),
  showResults: (q, tracks) => CarPlayHelper.push(buildSearchResults(q, tracks, isOffline())),
  warn: (m) => logWarn('carplay', m),
});

/**
 * The fallback for the card in the Search tab (Diagnostics), set each time the tab is filled because the player library
 * builds the tab. The tabs can still be on their way right after connecting. False: the tab shows the card.
 */
async function addSearchButton(): Promise<boolean> {
  let state = 'no tabs';
  for (let i = 0; i < 10 && state === 'no tabs'; i++) {
    if (i) await new Promise((r) => setTimeout(r, 200));
    state = (await carPlaySearch?.addButton('Type to search', SEARCH_TAB).catch(msg)) ?? 'missing';
  }
  if (state !== 'ok') logWarn('carplay', `search button not shown: ${state}`);
  return state === 'ok';
}

/** Shows the keyboard; when the car or CarPlay does not allow it, a plain list with the recent searches. */
async function openSearch(): Promise<void> {
  const state = (await carPlaySearch?.open().catch(msg)) ?? 'missing';
  if (state === 'opened') return log('carplay', `search opened with the ${usesSearchButton() ? 'button' : 'card'}`);
  logWarn('carplay', `search not shown: ${state}`);
  CarPlayHelper.push(buildNoKeyboard(recentSearches(), state === 'keyboardOff', canSiri));
}

/** Hides CarPlay's "Not Playing" bar while no song is loaded (iOS 27). */
const miniPlayer = createMiniPlayer(
  (on) => carPlaySearch?.setMiniPlayer(on).then((ok) => log('carplay', ok ? `mini player ${on ? 'on' : 'off'}` : 'mini player cannot be hidden here')),
  (e) => logWarn('carplay', 'mini player not changed', msg(e)),
);

const playingTrack = () => playerState().queue[playerState().index] as Track | undefined;

/** Our own symbol tiles (Shuffle, Search, Liked Songs...) in the colour of the song. */
const tiles = createTileColor({
  palette: paletteFor,
  on: () => usePaletteStore.getState().matchColors,
  send: (color) => carPlaySearch?.setTileColor(color).then(() => log('carplay', `tiles ${color ?? 'grey'}`)),
  failed: (e) => logWarn('carplay', 'tiles not coloured', msg(e)),
});

// ---- lyrics ----

const carLyrics = createCarLyrics({
  song: () => {
    const s = playerState();
    const track = playingTrack();
    const video = useVideoStore.getState();
    const shift = track && video.mode === 'video' ? (offsetSec(track.id, video.videoId) ?? 0) : 0;
    const own = track ? (useLyricsOffsets.getState().offsets[track.id] ?? 0) : 0;
    return { trackId: track?.id, playing: s.status === 'playing' || s.status === 'buffering', running: s.status === 'playing', position: s.position, duration: s.duration, offsetMs: own - shift * 1000 };
  },
  load: async () => {
    const track = playingTrack();
    return track ? lookupLyrics(track) : { status: 'none', lyrics: null };
  },
  push: (t) => CarPlayHelper.push(t),
  update: (t) => CarPlayHelper.update(t),
  seek: (sec) => void seekTo(sec),
  toggle: () => void togglePlay(),
});

/** "<id>:disabled" is a state our nitro-player patch reads: the button is dimmed and crossed out, and can't be pressed. */
const lyricsButton = createLyricsButton({
  lookup: lookupLyrics,
  setDisabled: (trackId, off) => TrackPlayer.setNotificationButtonState({ buttonId: `${LYRICS_BUTTON}:disabled`, trackIds: [trackId], isActive: off }),
});

// ---- loaders ----

let screen: CarScreen | null = null;
let homeCards = 0;
let screenLogged = '';

/** Cards that fill the car's first screen. */
async function fitHome(): Promise<number> {
  try {
    screen = (canSearch && (await carPlaySearch?.screenSize())) || null;
  } catch (e) {
    screen = null;
    logWarn('carplay', 'screen size unavailable', msg(e));
  }
  homeCards = homeCardCount(screen);
  const line = screen
    ? `screen ${screen.width}x${screen.height} (${screen.source}), text ${screen.textScale.toFixed(2)}, limits ${screen.maxCards} cards, ${screen.maxRows} rows, ${screen.maxSections} sections`
    : 'screen size unknown';
  if (`${line}${homeCards}` !== screenLogged) log('carplay', `${line}: ${homeCards} cards first on Home`);
  screenLogged = `${line}${homeCards}`;
  return homeCards;
}

/** What Home shows now; its headings and cards are answered from it. */
let shown: HomeSection[] = [];
/** The Home last given to CarPlay, and one that is ready for its next question. */
let drawn = '';
let ready: CarPlayListTemplate | undefined;

async function makeHome(wait: boolean): Promise<CarPlayListTemplate> {
  const first = await fitHome();
  const loaded = playingTrack();
  const resume = loaded ? undefined : savedTrack();
  const searches = canSearch ? undefined : recentSearches();
  const limit = Math.min(MAX_SECTIONS, screen?.maxRows || MAX_SECTIONS, screen?.maxSections || MAX_SECTIONS) - Math.min(searches?.length ?? 0, MAX_RECENT_SEARCHES);
  const build = (feed: Shelf[] | undefined) => homeSections(homeInput(feed, redrawHome), { first, limit, hide: [loaded?.id, resume?.id], reserved: resume ? 1 : 0 });

  await restoreQueryCache();
  let offline = false;
  // The saved feed, or the user's own music until the feed is here. Only an empty Home waits for it.
  const feed = homeShelves(redrawHome);
  const saved = queryClient.getQueryData<Shelf[]>(HOME_KEY);
  shown = build(saved);
  if (!saved) {
    const arrived = feed.then(
      () => true,
      (e) => {
        logWarn('carplay', 'home feed unavailable', msg(e));
        return false;
      },
    );
    if (shown.length || !wait) void arrived.then((ok) => ok && redrawHome());
    else {
      offline = !(await arrived);
      shown = build(queryClient.getQueryData<Shelf[]>(HOME_KEY));
    }
  }
  return buildHome({ sections: shown, resume, offline, recentSearches: searches });
}

async function loadHome(): Promise<CarPlayListTemplate> {
  const home = ready ?? (await makeHome(true));
  ready = undefined;
  const next = JSON.stringify(home);
  if (next !== drawn) log('carplay', `home: ${shown.map((s) => `${s.id} ${s.cards.length}`).join(', ') || 'empty'}`);
  drawn = next;
  return home;
}

/** Draws Home again only when it would look different: CarPlay can lose the place of the dial with every redraw. */
function redrawHome(): void {
  if (!CarPlayHelper.isConnected()) return;
  makeHome(false)
    .then((home) => {
      if (JSON.stringify(home) === drawn) return;
      ready = home;
      CarPlayHelper.reload('home');
    })
    .catch((e) => logWarn('carplay', 'home not redrawn', msg(e)));
}

const homeSection = async (id: string): Promise<HomeSection | undefined> => {
  if (!shown.length) await makeHome(true);
  return shown.find((s) => s.id === id);
};

/** Real library data: liked tracks, saved playlists, and saved + recently played albums/artists. */
export function libraryData(): LibraryData {
  const { liked, saved } = libraryState();
  const h = getHistory();
  const pick = (f: 'albums' | 'artists') => libraryItems(f, saved, h, 'recent').map((x) => ({ id: x.id, name: x.kind === 'artist' ? x.name : x.title, artwork: x.artwork }));
  const local = libraryState().playlists.map((p) => ({ id: `local:${p.id}`, name: p.name, artwork: p.art[0] ?? [], subtitle: count(p.count) }));
  const playlists = [...local, ...saved.filter((x) => x.kind === 'playlist').map((p) => ({ id: p.id, name: p.title, artwork: p.artwork, subtitle: p.author }))];
  return { liked, recentAlbums: pick('albums'), recentArtists: pick('artists'), playlists };
}

type Group = DownloadsData['groups'][number];

/** Also for Android Auto. Songs from this iPhone are on the device like downloads, so they are listed here too. */
export function downloadsData(all = downloadedGroups()): { tracks: Track[]; groups: Group[] } {
  const tracks = [...downloadedTracks(), ...localTracks()];
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return { tracks, groups: all.map((g) => ({ kind: g.kind, id: g.id, name: g.name, count: g.trackIds.length, artwork: byId.get(g.trackIds[0])?.artwork ?? [] })) };
}

/** Everything that plays without a network, each song once: downloads, songs saved automatically and songs from this iPhone. */
const savedSongs = () => offlineSongs(downloadedTracks(), autoCachedTracks(), localTracks());

const downloadsScreen = (): CarPlayListTemplate => {
  const d = downloadsData(downloadedCollections());
  return buildDownloads({ ...d, auto: autoCachedTracks(), total: savedSongs().length }, cards, screen?.maxRows || MAX_ROWS);
};

/** A download's cover from its first song, like its row: the copy on this device, so it shows offline. */
function groupCover(first: Track | undefined): Track['artwork'] {
  const file = first && savedArtworkUrl(first.id);
  // A "-lb" file has black bars.
  return file && !file.endsWith('-lb.jpg') ? [{ url: file, width: 400, height: 400 }] : (first?.artwork ?? []);
}

async function loader(id: string): Promise<CarList | null> {
  log('carplay', `load ${id}`);
  if (id === 'home') return loadHome();
  if (id === 'library') return buildLibrary({ ...libraryData(), recents: canSearch ? getHistory().length : undefined });
  if (id === 'search') return buildSearch(recentSearches(), cards, usesSearchButton() && (await addSearchButton()));
  if (id === 'recents') return buildRecents(getHistory());
  if (id === 'downloads') return downloadsScreen();

  const open = parseOpenId(id);
  if (!open) return null;
  try {
    switch (open.what) {
      case 'album':
        return buildAlbum(await album(open.id), cards);
      case 'artist': {
        const page = await artist(open.id);
        // The picture of the first visit stays, as on the phone.
        const known = artistPicture(open.id);
        if (!known) saveArtistPicture(open.id, page.artist.artwork);
        return buildArtist(page, cards, known ?? page.artist.artwork.slice(0, 1));
      }
      case 'dgroup': {
        const g = downloadedCollections().find((x) => `${x.kind}:${x.id}` === open.id);
        const byId = new Map(downloadedTracks().map((t) => [t.id, t]));
        const tracks = (g?.trackIds ?? []).flatMap((id) => byId.get(id) ?? []);
        const what = g?.kind === 'album' ? 'Album' : g?.kind === 'mix' ? 'Mix' : 'Playlist';
        // Liked Songs has a heart, not a cover.
        return buildPlaylist(`dg:${open.id}`, g?.name ?? 'Downloaded', tracks, cards, { ctx: `dg:${open.id}`, what, artwork: g?.kind === 'liked' ? undefined : groupCover(tracks[0]) });
      }
      case 'playlist': {
        if (open.id.startsWith('local:')) {
          const pl = libraryState().playlists.find((x) => x.id === open.id.slice(6));
          return buildPlaylist(open.id, pl?.name ?? 'Playlist', localPlaylistTracks(open.id.slice(6)), cards, { artwork: pl?.art[0] });
        }
        const p = await playlist(open.id);
        return buildPlaylist(open.id, p.playlist.title, p.tracks, cards, { artwork: p.playlist.artwork });
      }
      case 'shelf': {
        const s = await homeSection(open.id);
        return s ? buildShelf(s.id, s.title, s.items, `home:${s.id}`) : null;
      }
      case 'mix': {
        const tracks = mixTracks(open.id);
        const artwork = listMixes().find((m) => m.id === open.id)?.artwork ?? tracks[0]?.artwork;
        return buildPlaylist(`mix:${open.id}`, mixInfo(open.id).title, tracks, cards, { ctx: `mix:${open.id}`, artwork, what: 'Mix' });
      }
      case 'autosaved':
        return buildAutoSaved(autoCachedTracks(), cards);
      case 'downloads':
        return downloadsScreen();
      case 'recents':
        return buildRecents(getHistory());
      case 'search':
        return buildSearchResults(open.id, await carSearch.results(open.id), isOffline());
      case 'liked':
        return buildLiked(libraryState().liked, cards);
      case 'library':
        if (open.id === 'playlists') return buildLibraryPlaylists(libraryData().playlists ?? []);
        return open.id === 'albums' ? buildLibraryAlbums(libraryData().recentAlbums) : buildLibraryArtists(libraryData().recentArtists);
    }
  } catch (e) {
    logWarn('carplay', `load ${id} failed`, msg(e));
    if (open.what === 'search') return buildSearchFailed(open.id);
    return buildOffline(id, open.what === 'album' ? 'Album' : open.what === 'artist' ? 'Artist' : 'Playlist');
  }
  return null;
}

// ---- playing ----

/** Resolves a row's context key to its tracks. Everything derives from the cache, so rows work right after a cold start. */
async function resolveContext(ctx: string): Promise<{ tracks: Track[]; source: string; name?: string } | undefined> {
  if (ctx === 'recents') return { tracks: getHistory(), source: 'recents' };
  if (ctx === 'downloads') return { tracks: [...downloadedTracks(), ...localTracks()], source: 'downloads' };
  if (ctx === 'offline') return { tracks: savedSongs(), source: 'downloads' };
  if (ctx === 'autosaved') return { tracks: autoCachedTracks(), source: 'downloads' };
  if (ctx.startsWith('dg:')) {
    const g = downloadedCollections().find((x) => `dg:${x.kind}:${x.id}` === ctx);
    const byId = new Map(downloadedTracks().map((t) => [t.id, t]));
    return { tracks: (g?.trackIds ?? []).flatMap((id) => byId.get(id) ?? []), source: ctx };
  }
  if (ctx === 'device') return { tracks: localTracks(), source: 'device' };
  // The source the phone uses, so Jump back in knows the playlist.
  if (ctx.startsWith('playlist:local:')) return { tracks: localPlaylistTracks(ctx.slice(15)), source: ctx.slice(9) };
  if (ctx === 'liked') return { tracks: libraryState().liked, source: 'liked' };
  const cut = ctx.indexOf(':');
  const kind = ctx.slice(0, cut);
  const id = ctx.slice(cut + 1);
  switch (kind) {
    case 'search':
      return { tracks: await carSearch.find(id), source: 'search' };
    case 'home': {
      const tracks = (await homeSection(id))?.items.filter((x): x is Track => x.kind === 'track');
      return tracks?.length ? { tracks, source: 'home' } : undefined;
    }
    case 'mix':
      return { tracks: mixTracks(id), source: ctx, name: mixInfo(id).title };
    case 'artistmix': {
      const mix = artistMixSeed(id);
      return mix && { tracks: [mix.track], source: 'home-mix', name: mix.name };
    }
    case 'album':
      return { tracks: (await album(id)).tracks, source: ctx };
    case 'artist':
      return { tracks: (await artist(id)).topSongs, source: ctx };
    case 'playlist':
      return { tracks: (await playlist(id)).tracks, source: ctx };
  }
}

async function playRow(id: string): Promise<void> {
  const a = parseRowId(id);
  switch (a.kind) {
    case 'find':
      return openSearch();
    case 'info':
      return;
    case 'open': {
      // The heading of a card row. Rows and cards that open something are loaded by the player library itself.
      const screen = await loader(id);
      if (screen) CarPlayHelper.push(screen);
      return;
    }
    case 'resume': {
      if (await resumePlayback()) CarPlayHelper.showNowPlaying();
      return;
    }
    case 'retry':
      return CarPlayHelper.reload(a.target);
    case 'playctx': {
      const c = await resolveContext(a.ctx);
      if (!c?.tracks.length) return void logWarn('carplay', `empty context ${a.ctx}`);
      // Shuffle keeps the song it starts with first, so that one is picked here.
      await playTracks(c.tracks, a.shuffle ? Math.floor(Math.random() * c.tracks.length) : 0, { source: c.source, sourceName: c.name, shuffle: a.shuffle });
      return CarPlayHelper.showNowPlaying();
    }
    case 'track': {
      const c = await resolveContext(a.ctx).catch(() => undefined);
      const i = c ? c.tracks.findIndex((t) => t.id === a.videoId) : -1;
      if (c && i >= 0) await playTracks(c.tracks, i, { source: c.source, sourceName: c.name });
      else {
        // Context unavailable (cache evicted, offline): play the song itself; queue radio fills the rest.
        const known = [...getHistory(), ...playerState().queue].find((t) => t.id === a.videoId);
        await playTracks([known ?? { kind: 'track', id: a.videoId, title: 'Song', artists: [], artwork: [] }], 0, { source: 'carplay' });
      }
      return CarPlayHelper.showNowPlaying();
    }
    default:
      logWarn('carplay', `unhandled row ${id}`);
  }
}

// ---- setup ----

let started = false;
export function setupCarPlay(): void {
  if (started) return;
  started = true;
  if (Platform.OS !== 'ios' || !CarPlayHelper.isAvailable()) return;

  CarPlayHelper.setTemplateLoader(loader);
  const select = (id: string, where: string) => {
    log('carplay', `select ${id} in ${where}`);
    if (carLyrics.select(id)) return;
    playRow(id).catch((e) => logWarn('carplay', `select ${id} failed`, msg(e)));
  };
  CarPlayHelper.onSelect(select);
  callbackManager.subscribeToNotificationButtonPress((id) => {
    if (id === LYRICS_BUTTON && !lyricsButton.isDisabled(playingTrack()?.id)) carLyrics.show();
  });
  carPlaySearch?.addListener('onQuery', (e) => {
    // Tells dead keys from a failed search. The number only, never the text.
    if (e.text) log('carplay', `search letters: ${e.text.length}`);
    carSearch.onQuery(e.id, e.text);
  });
  carPlaySearch?.addListener('onButton', () => {
    void openSearch();
  });
  carPlaySearch?.addListener('onSelect', (e) => void carSearch.onSelect(e.id, e.row));
  carPlaySearch?.addListener('onRefused', (e) => {
    logWarn('carplay', `search refused: ${e.reason}`);
    CarPlayHelper.push(buildNoKeyboard(recentSearches(), false, canSiri));
  });
  carPlaySearch?.addListener('onScreen', () => {
    const before = homeCards;
    if (before) void fitHome().then((n) => n !== before && redrawHome());
  });
  carPlaySearch?.addListener('onSubmit', (e) => void carSearch.onSubmit(e.text));
  CarPlayHelper.set(buildRoot(canSearch, cards));

  // Plain subscription instead of useCarPlayConnection: there is no React tree on a CarPlay-only launch.
  let connectedNow = CarPlayHelper.isConnected();
  CarPlayHelper.onConnectionChange((connected) => {
    connectedNow = connected;
    log('carplay', connected ? 'connected' : 'disconnected');
    if (connected) onConnect();
    else {
      carLyrics.close();
      releaseQuick();
      ready = undefined;
    }
  });
  if (connectedNow) onConnect();

  // Keep Resume and the recent songs honest without redrawing on every progress tick.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const due = new Set<string>();
  const refreshSoon = (...ids: string[]) => {
    if (!CarPlayHelper.isConnected()) return;
    ids.forEach((i) => due.add(i));
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = [...due];
      due.clear();
      now.forEach((i) => (i === 'home' ? redrawHome() : CarPlayHelper.reload(i)));
    }, 1500);
  };
  /** The automatic songs change with every song played. Their list is drawn again only while its tab is not the open one, where it would jump. */
  let autoStale = false;
  const downloadsTab = buildRoot(canSearch, cards).templates.findIndex((t) => t.id === 'downloads');
  const refreshAuto = () => {
    if (!autoStale || !CarPlayHelper.isConnected()) return;
    void Promise.resolve(carPlaySearch?.selectedTab())
      .catch(() => undefined)
      .then((tab) => {
        if (!autoStale || tab === downloadsTab) return;
        autoStale = false;
        refreshSoon('downloads');
      });
  };
  useAutoCache.subscribe((s, prev) => {
    if (s.ids === prev.ids) return;
    autoStale = true;
    refreshAuto();
  });
  usePaletteStore.subscribe((s, prev) => {
    if (connectedNow && s.matchColors !== prev.matchColors) tiles.update(playingTrack());
  });
  usePlayerStore.subscribe((s, prev) => {
    if (connectedNow) miniPlayer.update(s);
    if (connectedNow) tiles.update(playingTrack());
    carLyrics.tick();
    if (CarPlayHelper.isConnected()) lyricsButton.update(playingTrack());
    const cur = s.queue[s.index]?.id;
    if (cur !== prev.queue[prev.index]?.id || (s.status === 'playing') !== (prev.status === 'playing')) {
      refreshSoon('home');
      refreshAuto();
    }
  });
  onHistoryChange(() => refreshSoon('home', 'recents', 'library'));
  // Searches made on the phone show up in the car too.
  storage.addOnValueChangedListener((key) => {
    if (key === RECENT_KEY) refreshSoon(canSearch ? 'search' : 'home');
  });
  useLibraryStore.subscribe(() => refreshSoon('library', 'home'));
  usePins.subscribe(() => refreshSoon('home'));
  onNetChange(() => refreshSoon('home'));
  onBackOnline(() => {
    carLyrics.retry();
    if (CarPlayHelper.isConnected()) lyricsButton.retry(playingTrack());
  });
  useAuth.subscribe((a, prev) => a.status !== prev.status && refreshSoon('home'));
  let dlRev = 0;
  useDownloads.subscribe((s) => {
    if (s.rev !== dlRev) {
      dlRev = s.rev;
      refreshSoon('downloads', 'home'); // Home has Ready offline
    }
  });
  log('carplay', 'templates registered');
}

function onConnect(): void {
  miniPlayer.forget();
  miniPlayer.update(playerState());
  tiles.forget();
  tiles.update(playingTrack());
  lyricsButton.retry(playingTrack());
  void carPlaySearch?.prepare().catch(warnSearch);
  void warmUp();
}

/** On connect with nothing playing: resolve the likely first track (Continue, else first quick pick) ahead of the tap. */
async function warmUp(): Promise<void> {
  const s = playerState();
  if (s.status === 'playing' || s.status === 'buffering') return;
  const resume = s.queue[s.index];
  if (resume) return void prefetch(resume.id);
  try {
    const first = heldQuick()[0] ?? quickPicks(await homeShelves())?.tracks[0];
    if (first) prefetch(first.id);
  } catch {
    /* offline: nothing to warm */
  }
}
