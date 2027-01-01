import { useState } from 'react';
import { Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { favouriteMinutes, forgotten, MIX_MINUTES, mixInfo, mixTracks, OFFLINE_MIXES, timedMix } from '../../mixes';
import type { Track } from '../../youtube/models';
import { Chip } from '../Controls';
import { songCount } from '../DownloadRows';
import { Header, Screen, useScreenTop } from '../Layout';
import { playSong } from '../playSong';
import { AnimatedFlashList, useScrollY } from '../scroll';
import { EmptyState } from '../States';
import { layout } from '../theme';
import { TrackRow } from '../TrackRow';
import { MixTile } from './MixTile';
import { KeepOffline, MixActions } from './parts';
import { useBuilt } from './useMixes';

const plays = (n: number, day: number): string => {
  const d = new Date(day * 86_400_000);
  const sameYear = d.getUTCFullYear() === new Date().getFullYear();
  return `${n} plays, last in ${d.toLocaleDateString(undefined, { month: 'long', timeZone: 'UTC', ...(sameYear ? {} : { year: 'numeric' }) })}`;
};

/** A mix that is one list of songs: header, play, save, keep offline. */
export function SongMixScreen({ id }: { id: string }) {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const [minutes, setMinutes] = useState<number>(30);
  const timed = id === 'timed';
  const { title, subtitle } = useBuilt(() => mixInfo(id), id);
  const tracks = useBuilt(() => (timed ? timedMix(minutes) : mixTracks(id)), `${id}:${minutes}`);
  const details = useBuilt(() => new Map(id === 'forgotten' ? forgotten().map((s) => [s.track.id, plays(s.plays, s.lastDay)]) : []), id);
  const have = useBuilt(favouriteMinutes);

  if (!tracks.length)
    return (
      <Screen top="header">
        <Header title={title} scrollY={scrollY} back inline />
        <EmptyState icon="square.stack.fill" title="Nothing here yet" body="This list fills up as you play and like songs." />
      </Screen>
    );
  const source = `mix:${id}`;
  const name = timed ? `${minutes} minute mix` : title;
  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={tracks}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(t: Track) => t.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={[styles.hero, { paddingTop: topInset + layout.heroGap }]}>
            <View style={styles.art}>
              <MixTile id={id} title={title} size={220} />
            </View>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>{title}</Text>
            <Text style={styles.meta}>{`${subtitle} • ${songCount(tracks.length)}`}</Text>
            {timed ? (
              <View style={styles.chips}>
                {MIX_MINUTES.filter((m) => m <= have).map((m) => <Chip key={m} label={`${m} min`} selected={m === minutes} onPress={() => setMinutes(m)} />)}
              </View>
            ) : null}
            <MixActions tracks={tracks} name={name} source={source} />
            {OFFLINE_MIXES.has(id) ? <KeepOffline id={id} /> : null}
          </View>
        }
        renderItem={({ item, index }: { item: Track; index: number }) => <TrackRow track={item} detail={details.get(item.id)} showDuration={!details.size} onPress={() => playSong(tracks, index, { source, sourceName: name })} />}
      />
      <Header title={title} scrollY={scrollY} back threshold={240} />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  list: { paddingBottom: theme.spacing.xl },
  hero: { paddingHorizontal: theme.spacing.lg, gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  art: { alignSelf: 'center' },
  title: { color: theme.colors.text, ...theme.typography.display, marginTop: theme.spacing.md },
  meta: { color: theme.colors.textSecondary, ...theme.typography.body },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.md },
}));
