import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, LayoutAnimation, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { playTracks } from '../../player';
import { loadMoodArt } from '../../search/moodArt';
import type { Mood } from '../../youtube/api';
import type { Album, Artist, MusicItem, Track } from '../../youtube/models';
import { useCharts } from '../../youtube/queries';
import { itemSheet, playEntry, trackSheet } from '../actions';
import { Artwork } from '../Artwork';
import { PlayButton } from '../Controls';
import { Icon } from '../Icon';
import { itemSubtitle, itemTitle } from '../itemText';
import { CARD, Card, SectionTitle } from '../Layout';
import { MoodTile } from '../MoodTile';
import { openAlbum, openArtist, openItem } from '../nav';
import { playSong } from '../playSong';
import { CardRow, Shelf } from '../Shelf';
import { Skeleton } from '../States';
import { TrackRow } from '../TrackRow';
import { useBusy } from '../useBusy';
import { ShelfSkeleton, SongsSkeleton, useLogOnce } from './parts';

/** Discover's sections. Each has its own shape on purpose: For you is the calm tab of even rows. */

const PEEK = 24;
const SIDE = 16;

/** New albums as cards almost as wide as the screen, one swipe each. */
export function Spotlight({ albums, loading }: { albums: Album[]; loading: boolean }) {
  const { width } = useWindowDimensions();
  const w = Math.min(width - SIDE * 2 - PEEK, 420);
  if (loading)
    return (
      <View style={styles.spotSkel}>
        <Skeleton width={w} height={w} radius={16} />
      </View>
    );
  if (!albums.length) return null;
  return (
    <FlatList
      horizontal
      data={albums}
      keyExtractor={(a) => a.id}
      showsHorizontalScrollIndicator={false}
      snapToInterval={w + SIDE}
      decelerationRate="fast"
      contentContainerStyle={styles.spots}
      renderItem={({ item }) => <SpotCard album={item} size={w} />}
    />
  );
}

function SpotCard({ album: a, size }: { album: Album; size: number }) {
  const [busy, run] = useBusy();
  const artist = a.artists.map((x) => x.name).join(', ');
  return (
    <View style={[styles.spot, { width: size, height: size }]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => openAlbum(a.id)} onLongPress={() => itemSheet(a)} delayLongPress={350} accessibilityRole="button" accessibilityLabel={`New ${(a.releaseType ?? 'album').toLowerCase()}: ${a.title}, ${artist}`}>
        <Artwork art={a.artwork} size={size} />
        <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.82)', 'rgba(0,0,0,0.96)']} locations={[0, 0.5, 1]} style={styles.spotShade} />
      </Pressable>
      <View style={styles.spotFoot} pointerEvents="box-none">
        <View style={styles.flex} pointerEvents="none">
          <Text style={styles.spotKind}>{`New ${(a.releaseType ?? 'album') === 'EP' ? 'EP' : (a.releaseType ?? 'album').toLowerCase()}`}</Text>
          <Text style={styles.spotTitle} numberOfLines={2}>{a.title}</Text>
          {artist ? <Text style={styles.spotSub} numberOfLines={1}>{artist}</Text> : null}
        </View>
        <View style={busy && styles.dim}>
          <PlayButton size={52} label={busy ? `Loading ${a.title}` : `Play ${a.title}`} onPress={() => run(() => playEntry(a))} />
        </View>
      </View>
    </View>
  );
}

export const TOP_DEFAULT = 5;

/** Top songs as one chart: number one large, the rest ranked under it; "Show all" opens the panel in place. */
export function ChartPanel({ songs, loading }: { songs: Track[]; loading: boolean }) {
  const [all, setAll] = useState(false);
  if (loading) return <SongsSkeleton rows={TOP_DEFAULT} under />;
  if (!songs.length) return null;
  const opts = { source: 'home-top', sourceName: 'Top songs' };
  const [first] = songs;
  const rest = songs.slice(1, all ? songs.length : TOP_DEFAULT);
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'));
    setAll((v) => !v);
  };
  return (
    <View>
      <SectionTitle title="Top songs" action="Play all" onAction={() => void playTracks(songs, 0, opts)} />
      <View style={styles.panel}>
        <Pressable style={({ pressed }) => [styles.one, pressed && styles.pressed]} onPress={() => playSong(songs, 0, opts)} onLongPress={() => trackSheet(first)} delayLongPress={350} accessibilityRole="button" accessibilityLabel={`Number 1: ${first.title}, ${itemSubtitle(first) ?? ''}`}>
          <Artwork art={first.artwork} size={96} style={styles.oneArt} />
          <View style={styles.flex}>
            <Text style={styles.oneRank}>Number 1</Text>
            <Text style={styles.oneTitle} numberOfLines={2}>{first.title}</Text>
            <Text style={styles.sub} numberOfLines={1}>{itemSubtitle(first)}</Text>
          </View>
        </Pressable>
        {rest.map((t, i) => (
          <TrackRow key={t.id} track={t} index={i + 1} showDuration={false} onPress={() => playSong(songs, i + 1, opts)} />
        ))}
        {songs.length > TOP_DEFAULT ? (
          <Pressable style={styles.panelMore} onPress={toggle} accessibilityRole="button">
            <Text style={styles.panelMoreText}>{all ? 'Show less' : `Show all ${songs.length}`}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

/** The first video across the screen, the others in a row under it. */
export function Videos({ videos }: { videos: MusicItem[] }) {
  const { width } = useWindowDimensions();
  const [first, ...rest] = videos;
  if (!first) return null;
  const w = width - SIDE * 2;
  return (
    <View>
      <SectionTitle title="New music videos" />
      <Pressable style={({ pressed }) => [styles.side, pressed && styles.pressed]} onPress={() => (first.kind === 'track' ? playSong([first], 0, { source: 'home-videos' }) : openItem(first))} onLongPress={() => itemSheet(first)} delayLongPress={350} accessibilityRole="button" accessibilityLabel={`${itemTitle(first)}, ${itemSubtitle(first) ?? ''}`}>
        <View>
          <Artwork art={first.artwork} size={w} wide style={styles.videoArt} />
          <View style={styles.videoPlay}>
            <Icon name="play.fill" size={22} tintColor="#fff" />
          </View>
        </View>
        <Text style={styles.videoTitle} numberOfLines={1}>{itemTitle(first)}</Text>
        <Text style={styles.sub} numberOfLines={1}>{itemSubtitle(first)}</Text>
      </Pressable>
      <Shelf items={rest} source="home-videos" wide />
    </View>
  );
}

/** Popular artists by rank. */
export function TopArtists() {
  const q = useCharts();
  useLogOnce(q.isError, 'charts', q.error);
  if (q.isLoading) return <ShelfSkeleton />;
  const ranked = (q.data?.artists ?? []).slice(0, 20).map((artist, i) => ({ artist, rank: i + 1 }));
  return <CardRow title="Top artists" items={ranked} keyOf={(r) => r.artist.id} render={(r) => <RankedArtist {...r} />} />;
}

function RankedArtist({ artist: a, rank }: { artist: Artist; rank: number }) {
  const size = CARD.artist;
  const cover = (
    <View>
      <Artwork art={a.artwork} size={size} round />
      <View style={styles.rank}>
        <Text style={styles.rankText}>{rank}</Text>
      </View>
    </View>
  );
  return <Card art={[]} cover={cover} size={size} round title={a.name} label={`Number ${rank}: ${a.name}`} onPress={() => openArtist(a.id)} onLongPress={() => itemSheet(a)} />;
}

export function ChartPlaylists({ large }: { large?: boolean }) {
  const q = useCharts();
  useLogOnce(q.isError, 'charts', q.error);
  if (q.isLoading) return <ShelfSkeleton />;
  return <Shelf title="Top playlists" items={q.data?.playlists ?? []} source="home-charts" large={large} />;
}

/** Colourful genre tiles; Search has all of them. */
export function Genres({ genres }: { genres: Mood[] }) {
  // Missing tile pictures are fetched one page at a time, as on Search.
  useEffect(() => (genres.length ? loadMoodArt(genres) : undefined), [genres]);
  if (!genres.length) return null;
  return (
    <View>
      <SectionTitle title="Browse genres" action="See all" onAction={() => router.navigate('/search')} />
      <View style={styles.genres}>
        {genres.map((m) => (
          <MoodTile key={m.title} mood={m} onPress={() => router.push({ pathname: '/mood', params: { params: m.params, title: m.title } })} />
        ))}
      </View>
    </View>
  );
}

/** Two columns of small tiles: many things at a glance. Songs queue the ones after them. */
export function Tiles({ title, items, queue, source, action, onAction }: { title: string; items: MusicItem[]; /** All songs to queue when only some are shown. */ queue?: Track[]; source: string; action?: string; onAction?: () => void }) {
  if (!items.length) return null;
  const tracks = queue ?? items.filter((i): i is Track => i.kind === 'track');
  return (
    <View>
      <SectionTitle title={title} action={action} onAction={onAction} />
      <View style={styles.tiles}>
        {items.map((it) => {
          const sub = it.kind === 'album' ? it.artists.map((a) => a.name).join(', ') : itemSubtitle(it);
          return (
            <Pressable
              key={`${it.kind}-${it.id}`}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              onPress={() => (it.kind === 'track' ? playSong(tracks, tracks.indexOf(it), { source, sourceName: title }) : openItem(it))}
              onLongPress={() => itemSheet(it)}
              delayLongPress={350}
              accessibilityRole="button"
              accessibilityLabel={[itemTitle(it), sub].filter(Boolean).join(', ')}>
              <Artwork art={it.artwork} size={64} style={styles.tileArt} />
              <View style={styles.tileText}>
                <Text style={styles.tileTitle} numberOfLines={sub ? 1 : 2}>{itemTitle(it)}</Text>
                {sub ? <Text style={styles.tileSub} numberOfLines={1}>{sub}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  dim: { opacity: 0.5 },
  side: { marginHorizontal: SIDE },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
  spots: { paddingHorizontal: SIDE, paddingTop: theme.spacing.sm, gap: SIDE },
  spotSkel: { paddingHorizontal: SIDE, paddingTop: theme.spacing.sm },
  spot: { borderRadius: theme.radii.lg, overflow: 'hidden', backgroundColor: theme.colors.surfaceElevated },
  spotShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: '70%' },
  spotFoot: { position: 'absolute', left: 20, right: 20, bottom: 20, flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.lg },
  spotKind: { color: 'rgba(255,255,255,0.86)', ...theme.typography.body },
  spotTitle: { color: '#fff', ...theme.typography.display },
  spotSub: { color: 'rgba(255,255,255,0.86)', ...theme.typography.bodyLarge },
  panel: { marginHorizontal: SIDE, borderRadius: theme.radii.lg, overflow: 'hidden', backgroundColor: theme.colors.surfaceHigh, paddingBottom: theme.spacing.sm },
  one: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg, padding: theme.spacing.lg, paddingBottom: theme.spacing.md },
  oneArt: { borderRadius: theme.radii.md },
  oneRank: { color: theme.colors.accent, ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
  oneTitle: { color: theme.colors.text, ...theme.typography.title },
  panelMore: { height: 48, alignItems: 'center', justifyContent: 'center' },
  panelMoreText: { color: theme.colors.text, ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
  videoArt: { borderRadius: theme.radii.lg },
  videoPlay: { position: 'absolute', right: 12, bottom: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.62)' },
  videoTitle: { color: theme.colors.text, ...theme.typography.heading, marginTop: 10 },
  rank: { position: 'absolute', left: 0, bottom: 0, minWidth: 38, height: 38, paddingHorizontal: 6, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.text, borderWidth: 3, borderColor: theme.colors.background },
  rankText: { color: '#000', ...theme.typography.heading },
  genres: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, paddingHorizontal: SIDE },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: theme.spacing.md, paddingHorizontal: SIDE },
  tile: { width: '48.3%', height: 64, flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: theme.radii.md, overflow: 'hidden', backgroundColor: theme.colors.surfaceElevated },
  tileArt: { borderRadius: 0 },
  tileText: { flex: 1, paddingRight: theme.spacing.sm },
  tileTitle: { color: theme.colors.text, ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
  tileSub: { color: theme.colors.textSecondary, ...theme.typography.caption },
}));
