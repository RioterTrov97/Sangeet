import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedStyle } from 'react-native-reanimated';
import { StyleSheet } from 'react-native-unistyles';

import { useAuth } from '../auth/store';
import { useAutoCache } from '../downloads/autoCache';
import { useDownloads } from '../downloads/manager';
import { useIsOffline } from '../downloads/net';
import { genreTiles, moodBlocks, moodChips, moodLook, type MoodBlock } from '../home/discover';
import { accountFeed, dedupeInto, DISCOVER_ORDER, filterFeed, findSupermix, homeOrder, itemKey, mergeReleases, quickSongs, splitReleases, ytQuickPicks, type HomeRowId } from '../home/layout';
import { boostLiked } from '../home/personalize';
import { mergeHistory } from '../player/history';
import { logWarn } from '../util/log';
import { getJson, setJson } from '../util/storage';
import type { Mood } from '../youtube/api';
import type { Album, Artist, Shelf as ShelfModel } from '../youtube/models';
import { deviceRegion, useArtistSongs, useExplore, useHome, useHomeMore, useMoodPage, useMoods, useYtHistory } from '../youtube/queries';
import { queryClient } from '../youtube/queryClient';
import { AvatarMenu, HistoryButton } from './AvatarMenu';
import { Chip } from './Controls';
import { useFloatingInset } from './floating';
import { isOfflineRow, OfflineRowView, offlineRows, type OfflineRow } from './home/OfflineHome';
import { MoodBlockView } from './home/mood';
import { ShelfSkeleton, SongsSkeleton } from './home/parts';
import { HomeSection, type HomeContent, type SectionId } from './home/sections';
import { usePersonal } from './home/usePersonal';
import { useRememberPlaces } from './home/usePlaces';
import { Screen, TabHeader, TintedBackground, useTabTop } from './Layout';
import { mix } from './palette/color';
import { tileColor } from './palette/tiles';
import { AnimatedFlashList, useScrollY, type ScrollTarget } from './scroll';
import { Shelf } from './Shelf';
import { EmptyState, ErrorState } from './States';

export function greeting(hour = new Date().getHours()): string {
  if (hour < 5) return 'Good night';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/** What the top button row has selected. */
type Tab = 'foryou' | 'discover' | Mood;

type Row = OfflineRow | { type: 'banner' } | { type: 'section'; id: SectionId } | { type: 'shelf'; shelf: ShelfModel } | { type: 'mood'; mood: Mood; shelves: ShelfModel[]; block: MoodBlock } | { type: 'moodLoading' } | { type: 'moodFailed' } | { type: 'moodEmpty' };

const rowKey = (r: Row, i: number): string => {
  switch (r.type) {
    case 'shelf': return `s-${r.shelf.title}-${i}`;
    case 'section': return `sec-${r.id}`;
    case 'mood': return `mood-${r.mood.params}-${r.block.kind}-${i}`;
    case 'offlineSong': return r.key;
    case 'offlineHead': return `h-${r.title}`;
    default: return r.type;
  }
};

const moodColor = (m: Mood) => moodLook(m.title).color ?? tileColor(m.title, m.color);

const SIGN_IN_HIDDEN = 'home.signInCardHidden';
const NO_ARTISTS: Artist[] = [];
/** Followed artists whose songs join Quick picks without an account (one request each, cached 12 h). */
const SONG_ARTISTS = 6;

export function HomeScreen() {
  useRememberPlaces();
  const floatInset = useFloatingInset();
  const offline = useIsOffline();
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const expired = useAuth((s) => s.status === 'expired');
  const dlRev = useDownloads((s) => s.rev);
  const savedBytes = useAutoCache((s) => s.bytes);
  const [tab, setTab] = useState<Tab>('foryou');
  const mood = typeof tab === 'object' ? tab : undefined;
  const [signInHidden, setSignInHidden] = useState(() => !!getJson<boolean>(SIGN_IN_HIDDEN));

  const home = useHome();
  const { data } = home;
  const more = useHomeMore(!!data && !offline);
  const explore = useExplore();
  const ex = explore.data;
  const personal = usePersonal();
  const remoteHistory = useYtHistory().data;
  const pickedArtists = useMemo(() => (signedIn || offline ? NO_ARTISTS : personal.followed.slice(0, SONG_ARTISTS)), [signedIn, offline, personal.followed]);
  const artistSongs = useArtistSongs(pickedArtists);
  const moodTiles = useMoods().data;
  const moods = useMemo(() => moodChips(moodTiles, deviceRegion()), [moodTiles]);
  const moodPage = useMoodPage(mood?.params, !offline);
  useEffect(() => {
    if (more.isError) logWarn('home', `home continuation failed, no more shelves: ${more.error instanceof Error ? more.error.message : more.error}`);
  }, [more.isError, more.error]);

  const { content, feed } = useMemo<{ content: HomeContent; feed: ShelfModel[] }>(() => {
    const liked = personal.liked;
    const yt = ytQuickPicks(data);
    const loading = !ex && !explore.isError;
    // Wait for the feed the songs come from rather than showing others first and swapping them.
    const quickLoading = signedIn ? home.isLoading : loading && !personal.personalised;
    const quick = quickLoading ? { title: '', tracks: [] } : quickSongs({
      yt,
      popular: [...(ex?.topSongs ?? []), ...(ex?.videos ?? [])],
      recent: signedIn && remoteHistory?.length ? mergeHistory(personal.recent, remoteHistory, 20) : personal.recent,
      top: personal.artists.map((a) => a.topTrack),
      followed: artistSongs,
      signedIn,
      personalised: personal.personalised,
    });
    const exclude = new Set(quick.tracks.map(itemKey));
    const fullFeed = data ? [...data, ...more.shelves.filter((m) => !data.some((d) => d.title === m.title))] : [];
    const account = signedIn ? accountFeed(fullFeed) : undefined;
    const supermix = signedIn ? findSupermix(fullFeed) : undefined;
    const albums = ex?.newAlbums?.length || ex?.newSingles?.length ? (ex?.newAlbums ?? []) : (ex?.newReleases ?? []).filter((i): i is Album => i.kind === 'album');
    const split = splitReleases(boostLiked(albums, liked, 3), boostLiked(ex?.newSingles ?? [], liked, 3));
    const releases = { spotlight: split.spotlight, moreReleases: split.rest };
    const content: HomeContent = {
      signedIn,
      personal,
      quick,
      hero: supermix ? { kind: 'supermix', playlist: supermix } : personal.personalised && personal.artists.length ? { kind: 'artist', artist: personal.artists[0] } : undefined,
      listenAgain: account?.listenAgain ?? [],
      mixes: account?.mixes ?? [],
      topSongs: boostLiked(ex?.topSongs ?? [], liked, 3).slice(0, 10),
      newReleases: mergeReleases(boostLiked(albums, liked, 3), boostLiked(ex?.newSingles ?? [], liked, 3)),
      ...releases,
      genres: genreTiles(moodTiles, deviceRegion()),
      discover: tab === 'discover',
      videos: dedupeInto(ex?.videos ?? [], new Set(), { max: 10 }),
      exclude,
      quickLoading,
      loading,
    };
    return { content, feed: account ? account.shelves : filterFeed(fullFeed, new Set(exclude), ['Quick picks']) };
  }, [data, home.isLoading, signedIn, personal, artistSongs, explore.isError, ex, more.shelves, remoteHistory, moodTiles, tab]);

  const followed = personal.followed.length > 0;
  const order = useMemo(() => homeOrder({ signedIn, personalised: personal.personalised, followed }), [signedIn, personal.personalised, followed]);
  const failed = home.isError && explore.isError && !data && !ex;
  const rows = useMemo<Row[]>(() => {
    if (offline) return offlineRows();
    const banner: Row[] = expired ? [{ type: 'banner' }] : [];
    if (mood) {
      const shelves = moodPage.data;
      if (!shelves) return [...banner, { type: moodPage.isError ? 'moodFailed' : 'moodLoading' }];
      if (!shelves.length) return [...banner, { type: 'moodEmpty' }];
      return [...banner, ...moodBlocks(moodLook(mood.title).songs, shelves).map((block): Row => ({ type: 'mood', mood, shelves, block }))];
    }
    if (failed) return [];
    if (tab === 'discover') return [...banner, ...DISCOVER_ORDER.map((id): Row => ({ type: 'section', id }))];
    const shown = order.filter((id) => id !== 'signin' || (!signInHidden && !expired));
    return [...banner, ...shown.flatMap((id: HomeRowId): Row[] => (id === 'feed' ? feed.map((shelf) => ({ type: 'shelf', shelf })) : [{ type: 'section', id }]))];
    // dlRev / savedBytes: the offline rows read the downloads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline, dlRev, savedBytes, expired, mood, moodPage.data, moodPage.isError, failed, tab, order, feed, signInHidden]);

  const { scrollY, onScroll } = useScrollY();
  /** The mood's colour behind the header; it leaves with the first scroll so rows stay easy to read. */
  const tintFade = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 260], [1, 0], Extrapolation.CLAMP) }));
  const list = useRef<ScrollTarget>(null);
  const pick = (next: Tab) => {
    setTab(next);
    list.current?.scrollToOffset({ offset: 0, animated: false });
  };

  const refresh = (): Promise<unknown> => {
    if (mood) return Promise.all([moodPage.refetch(), queryClient.invalidateQueries({ queryKey: ['yt', 'mood-songs', mood.params] })]);
    return failed ? Promise.all([home.refetch(), explore.refetch()]) : tab === 'discover' ? explore.refetch() : home.refetch();
  };
  // Spinner only for a pull: the launch refresh of the cached Home must not open the refresh control (on iOS it pushes the list down, then slides it back up).
  const [pulling, setPulling] = useState(false);
  const pullRefresh = () => {
    setPulling(true);
    void refresh().finally(() => setPulling(false));
  };
  const hideSignIn = () => {
    setSignInHidden(true);
    setJson(SIGN_IN_HIDDEN, true);
  };
  const paging = !offline && tab === 'foryou' && order.includes('feed') && more.hasNextPage && !more.isFetchingNextPage;

  const renderRow = (row: Row) => {
    if (isOfflineRow(row)) return <OfflineRowView row={row} />;
    switch (row.type) {
      case 'banner': return <Banner />;
      case 'section': return <HomeSection id={row.id} content={content} onDiscover={() => pick('discover')} onDismissSignIn={hideSignIn} />;
      case 'shelf': return <Shelf title={row.shelf.title} items={row.shelf.items} source="home" />;
      case 'mood': return <MoodBlockView mood={row.mood} color={moodColor(row.mood)} shelves={row.shelves} block={row.block} />;
      case 'moodLoading': return <View><SongsSkeleton /><ShelfSkeleton /></View>;
      case 'moodFailed': return <ErrorState message={`Could not load ${mood?.title ?? 'this mood'}`} onRetry={() => void refresh()} />;
      case 'moodEmpty': return <EmptyState title="Nothing here" body="This mood has no music right now." />;
    }
  };

  const topInset = useTabTop(!offline); // offline: no button row, so no room for it
  return (
    <Screen top="under" glow={!mood}>
      {mood && !offline ? (
        <Animated.View style={[StyleSheet.absoluteFill, tintFade]} pointerEvents="none">
          <TintedBackground color={mix(moodColor(mood), '#121212', 0.45)} height={420} />
        </Animated.View>
      ) : null}
      <AnimatedFlashList
        ref={list}
        data={rows}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: topInset, paddingBottom: floatInset }}
        refreshing={pulling}
        onRefresh={pullRefresh}
        onEndReached={() => paging && void more.fetchNextPage()}
        onEndReachedThreshold={1.5}
        keyExtractor={rowKey}
        getItemType={(r: Row) => (r.type === 'section' ? `section-${r.id}` : r.type === 'mood' ? `mood-${r.block.kind}-${r.block.kind === 'shelf' ? r.block.style : ''}` : r.type)}
        extraData={content}
        ListEmptyComponent={failed ? <ErrorState message="Could not load Home" onRetry={() => void refresh()} /> : null}
        renderItem={({ item }: { item: Row }) => renderRow(item)}
      />
      <TabHeader
        title={greeting()}
        scrollY={scrollY}
        left={<AvatarMenu />}
        right={<HistoryButton />}
        bar={
          offline ? undefined : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              <Chip label="For you" selected={tab === 'foryou'} onPress={() => pick('foryou')} />
              <Chip label="Discover" selected={tab === 'discover'} onPress={() => pick('discover')} />
              {moods.length ? <View style={styles.divider} /> : null}
              {moods.map((m) => {
                const on = mood?.title === m.title;
                return <Chip key={m.title} label={m.title} selected={on} onPress={() => pick(on ? 'foryou' : m)} />;
              })}
            </ScrollView>
          )
        }
      />
    </Screen>
  );
}

function Banner() {
  return (
    <Pressable style={[styles.banner, styles.bannerWarn]} onPress={() => router.push('/signin')} accessibilityRole="button" accessibilityLabel="Session expired, sign in again">
      <Text style={styles.bannerTitle}>Session expired, sign in again</Text>
      <Text style={styles.bannerBody}>Showing the anonymous Home. Tap to sign in.</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  chips: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  divider: { width: 1, height: 20, backgroundColor: '#4A4A4A' },
  banner: { marginHorizontal: theme.spacing.lg, marginBottom: theme.spacing.md, padding: theme.spacing.lg, borderRadius: theme.radii.lg, backgroundColor: theme.colors.surfaceElevated, gap: 2 },
  bannerWarn: { borderWidth: 1, borderColor: theme.colors.error },
  bannerTitle: { color: theme.colors.text, ...theme.typography.heading },
  bannerBody: { color: theme.colors.textSecondary, ...theme.typography.body },
}));
