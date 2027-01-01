import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { favouriteMinutes, listMixes, MIX_MINUTES, mixTracks, timedMix, type MixSummary } from '../../mixes';
import { togglePlay } from '../../player';
import { usePlayerStore } from '../../player/store';
import { Header, Screen, SectionTitle, useScreenTop } from '../Layout';
import { Chip, HeaderButton, PlayButton } from '../Controls';
import { tap } from '../haptic';
import { Icon } from '../Icon';
import { useScrollY } from '../scroll';
import { EmptyState } from '../States';
import { MixTile } from './MixTile';
import { useBuilt } from './useMixes';
import { go, openPlayer } from '../nav';
import { playSong } from '../playSong';

const openMix = (id: string) => go({ pathname: '/mixes/[id]', params: { id } });

/** Your Mixes: lists made from what is played on this phone. A list without enough songs is not shown. */
export function MixesScreen() {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const mixes = useBuilt(listMixes);
  const lists = mixes.filter((m) => m.id !== 'timed' && m.id !== 'skipped');
  const timed = mixes.some((m) => m.id === 'timed');
  const skipped = mixes.find((m) => m.id === 'skipped');
  return (
    <Screen top="header" mini>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} contentContainerStyle={[styles.content, { paddingTop: topInset }]}>
        {timed ? <TimedCard /> : null}
        {lists.length ? <SectionTitle title="Made from your listening" first={!timed} /> : null}
        {lists.map((m) => <MixRow key={m.id} mix={m} />)}
        {skipped ? (
          <>
            <SectionTitle title="Keep it tidy" first={!timed && !lists.length} />
            <MixRow mix={{ ...skipped, subtitle: `${skipped.count} song${skipped.count === 1 ? '' : 's'} in your playlists and Liked Songs` }} noPlay />
          </>
        ) : null}
        {!mixes.length ? <EmptyState icon="square.stack.fill" title="Your mixes appear as you listen" body="Play and like some songs, and lists like Most played show up here." action={{ label: 'Find something to play', onPress: () => go('/(tabs)/search' as never) }} /> : null}
      </Animated.ScrollView>
      <Header title="Your Mixes" scrollY={scrollY} back inline right={<HeaderButton name="gearshape" label="Your Mixes settings" onPress={() => go('/settings/mixes' as never)} />} />
    </Screen>
  );
}

function MixRow({ mix, noPlay }: { mix: MixSummary; noPlay?: boolean }) {
  const { theme } = useUnistyles();
  const source = `mix:${mix.id}`;
  const state = usePlayerStore((s) => (s.source === source ? (s.status === 'playing' || s.status === 'buffering' ? 2 : 1) : 0));
  const play = () => {
    tap();
    if (!state) return playSong(mixTracks(mix.id), 0, { source, sourceName: mix.title });
    void togglePlay();
    if (state === 1) openPlayer();
  };
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => openMix(mix.id)} accessibilityRole="button" accessibilityLabel={`${mix.title}, ${mix.subtitle}`}>
      <MixTile id={mix.id} title={mix.title} size={64} />
      <View style={styles.flex}>
        <Text style={styles.title} numberOfLines={1}>{mix.title}</Text>
        <Text style={styles.sub} numberOfLines={1}>{mix.subtitle}</Text>
      </View>
      {noPlay ? (
        <Icon name="chevron.right" size={16} tintColor={theme.colors.textSecondary} />
      ) : (
        <PlayButton size={38} fill="#fff" playing={state === 2} label={`${state === 2 ? 'Pause' : 'Play'} ${mix.title}`} onPress={play} />
      )}
    </Pressable>
  );
}

function TimedCard() {
  const [minutes, setMinutes] = useState<number>(30);
  const [seed, setSeed] = useState(() => Date.now());
  const have = useBuilt(favouriteMinutes);
  const options = MIX_MINUTES.filter((m) => m <= have);
  const pick = options.includes(minutes as never) ? minutes : (options[options.length - 1] ?? MIX_MINUTES[0]);
  const mix = useBuilt(() => timedMix(pick, seed), `${pick}:${seed}`);
  const total = Math.round(mix.reduce((n, t) => n + (t.durationSec ?? 0), 0) / 60);
  const play = () => {
    tap();
    playSong(mix, 0, { source: 'mix:timed', sourceName: `${pick} minute mix` });
    setSeed(Date.now()); // the next press brings other songs
  };
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.flex}>
          <Text style={styles.cardTitle} accessibilityRole="header">I have {pick} minutes</Text>
          <Text style={styles.cardSub}>{`${mix.length} of your favourites, ${total} min`}</Text>
        </View>
        <PlayButton size={52} label={`Play a ${pick} minute mix`} onPress={play} />
      </View>
      <View style={styles.minutes}>
        {options.map((m) => (
          <Chip key={m} label={`${m} min`} clear selected={m === pick} onPress={() => setMinutes(m)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: { paddingBottom: theme.spacing.xxl },
  flex: { flex: 1 },
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  title: { color: theme.colors.text, ...theme.typography.heading },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
  card: { marginTop: theme.spacing.sm, marginHorizontal: theme.spacing.lg, padding: theme.spacing.lg, borderRadius: theme.radii.md, backgroundColor: '#17402F', gap: theme.spacing.md },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
  cardTitle: { color: theme.colors.text, ...theme.typography.title },
  cardSub: { color: '#D5E6DD', ...theme.typography.body },
  minutes: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm },
}));
