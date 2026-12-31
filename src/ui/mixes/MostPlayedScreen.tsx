import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { Counted, CountedArtist } from '../../db/plays';
import { defaultPeriod, listened, mostPlayed, mostPlayedArtists, type Period } from '../../mixes';
import { listenedText } from '../../mixes/pick';
import { Artwork } from '../Artwork';
import { Chip } from '../Controls';
import { songCount } from '../DownloadRows';
import { Header, Screen, useScreenTop } from '../Layout';
import { openArtist } from '../nav';
import { playSong } from '../playSong';
import { AnimatedFlashList, useScrollY } from '../scroll';
import { EmptyState } from '../States';
import { TrackRow } from '../TrackRow';
import { KeepOffline, MixActions } from './parts';
import { useBuilt } from './useMixes';

const PERIODS: { key: Period; label: string; range: string; name: string }[] = [
  { key: 'week', label: 'Week', range: 'in the last 7 days', name: 'Most played this week' },
  { key: 'month', label: 'Month', range: 'in the last 30 days', name: 'Most played this month' },
  { key: 'year', label: 'Year', range: 'in the last 12 months', name: 'Most played this year' },
];
const plays = (n: number) => `${n} play${n === 1 ? '' : 's'}`;
type Row = { type: 'song'; song: Counted } | { type: 'artist'; artist: CountedArtist };

/** Most played songs and artists of the last week, month or year, with their counts. */
export function MostPlayedScreen() {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const [period, setPeriod] = useState<Period>(defaultPeriod);
  const [artists, setArtists] = useState(false);
  const p = PERIODS.find((x) => x.key === period)!;
  const songs = useBuilt(() => mostPlayed(period), period);
  const seconds = useBuilt(() => listened(period), period);
  const rows = useBuilt<Row[]>(() => (artists ? mostPlayedArtists(period).map((artist) => ({ type: 'artist' as const, artist })) : mostPlayed(period).map((song) => ({ type: 'song' as const, song }))), `${period}:${artists}`);
  const tracks = songs.map((s) => s.track);
  const source = `mix:most-played:${period}`;
  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={rows}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(r: Row) => (r.type === 'song' ? r.song.track.id : `a-${r.artist.id}`)}
        getItemType={(r: Row) => r.type}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={[styles.head, { paddingTop: topInset }]}>
            <View style={styles.chips}>
              {PERIODS.map((x) => <Chip key={x.key} label={x.label} selected={x.key === period} onPress={() => setPeriod(x.key)} />)}
              <View style={styles.flex} />
              <Pressable style={styles.tab} onPress={() => setArtists(false)} accessibilityRole="tab" accessibilityState={{ selected: !artists }}>
                <Text style={[styles.tabText, !artists && styles.tabOn]}>Songs</Text>
              </Pressable>
              <Pressable style={styles.tab} onPress={() => setArtists(true)} accessibilityRole="tab" accessibilityState={{ selected: artists }}>
                <Text style={[styles.tabText, artists && styles.tabOn]}>Artists</Text>
              </Pressable>
            </View>
            {songs.length ? (
              <>
                <Text style={styles.total}>{listenedText(seconds)}</Text>
                <Text style={styles.sub}>listened {p.range}</Text>
                <MixActions tracks={tracks} name={p.name} source={source} />
                {artists ? null : <KeepOffline id="most-played" label="Keep the monthly list offline" />}
              </>
            ) : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="chart.bar.fill" title={`Nothing played ${p.range}`} body="Songs you listen to are counted here." />}
        renderItem={({ item, index }: { item: Row; index: number }) =>
          item.type === 'song' ? (
            <TrackRow track={item.song.track} index={index} showDuration={false} detail={plays(item.song.plays)} onPress={() => playSong(tracks, index, { source, sourceName: p.name })} />
          ) : (
            <Pressable style={styles.artist} onPress={() => openArtist(item.artist.id)} accessibilityRole="button" accessibilityLabel={`${index + 1}. ${item.artist.name}, ${plays(item.artist.plays)}`}>
              <Text style={styles.rank}>{index + 1}</Text>
              <Artwork art={item.artist.artwork} size={48} round />
              <View style={styles.flex}>
                <Text style={styles.name} numberOfLines={1}>{item.artist.name}</Text>
                <Text style={styles.sub}>{`${songCount(item.artist.songs)} • ${plays(item.artist.plays)}`}</Text>
              </View>
            </Pressable>
          )
        }
      />
      <Header title="Most played" scrollY={scrollY} back inline />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  list: { paddingBottom: theme.spacing.xl },
  head: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  tab: { minHeight: 44, justifyContent: 'center', paddingHorizontal: theme.spacing.xs },
  tabText: { color: theme.colors.textSecondary, ...theme.typography.heading },
  tabOn: { color: theme.colors.text },
  total: { color: theme.colors.text, ...theme.typography.display, marginTop: theme.spacing.lg },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
  artist: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  rank: { width: 22, textAlign: 'center', color: theme.colors.textSecondary, ...theme.typography.body },
  name: { color: theme.colors.text, ...theme.typography.bodyLarge },
}));
