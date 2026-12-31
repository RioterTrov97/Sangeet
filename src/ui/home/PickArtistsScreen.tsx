import { router } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { pickGrid, pickLabel } from '../../home/pick';
import { followedArtists, isFollowing, toggleFollow } from '../../library/store';
import type { Artist, MusicItem } from '../../youtube/models';
import { useCharts, useSearchType } from '../../youtube/queries';
import { Artwork } from '../Artwork';
import { IconButton } from '../Controls';
import { tap } from '../haptic';
import { Icon } from '../Icon';
import { Screen } from '../Layout';
import { EmptyState, ErrorState, Skeleton } from '../States';

const COLS = 3;
const SEARCH_DELAY = 350;

function useDebounced(value: string): string {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), SEARCH_DELAY);
    return () => clearTimeout(t);
  }, [value]);
  return value.trim() ? v : ''; // clearing shows the popular artists at once
}

const isArtist = (i: MusicItem): i is Artist => i.kind === 'artist';

/** "Pick artists you like": follows artists on this phone, which fills Home without an account. Nothing changes until the button. */
export function PickArtistsScreen() {
  const { theme } = useUnistyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const face = Math.floor((width - theme.spacing.lg * (COLS + 1)) / COLS);
  const [followed] = useState(followedArtists);
  const before = useMemo(() => new Set(followed.map((a) => a.id)), [followed]);
  /** Every artist that is ticked, by id (kept as items: a search result is gone once the search is). */
  const [picked, setPicked] = useState(() => new Map(followed.map((a) => [a.id, a])));
  const [found, setFound] = useState<Artist[]>([]);
  const [text, setText] = useState('');
  const query = useDeferredValue(useDebounced(text)).trim();
  const charts = useCharts();
  const search = useSearchType(query, 'artist');
  const chosen = useMemo(() => new Set(picked.keys()), [picked]);
  const artists = useMemo(() => (query ? pickGrid([], [], search.items.filter(isArtist)) : pickGrid(found, followed, charts.data?.artists ?? [])), [query, search.items, found, followed, charts.data]);
  const source = query ? search : charts;

  const toggle = (a: Artist) => {
    tap();
    const on = !picked.has(a.id);
    setPicked((cur) => {
      const next = new Map(cur);
      if (on) next.set(a.id, a);
      else next.delete(a.id);
      return next;
    });
    if (on && query) setFound((l) => [a, ...l.filter((x) => x.id !== a.id)]);
  };
  const done = () => {
    for (const a of followed) if (!picked.has(a.id) && isFollowing(a.id)) toggleFollow(a);
    // Last first: the newest follow leads "Your artists", so they end up in the order they were ticked.
    for (const a of [...picked.values()].reverse()) if (!isFollowing(a.id)) toggleFollow(a);
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };
  const label = pickLabel(before, chosen);

  return (
    <Screen top="safe" glow={false}>
      <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.bar}>
          <IconButton name="chevron.left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
            Pick artists you like
          </Text>
        </View>
        <Text style={styles.lead}>Choose a few. You can change them any time.</Text>
        <View style={styles.field}>
          <Icon name="magnifyingglass" size={18} tintColor={theme.colors.textSecondary} />
          <TextInput style={styles.input} value={text} onChangeText={setText} placeholder="Search artists" placeholderTextColor={theme.colors.textSecondary} accessibilityLabel="Search artists" autoCorrect={false} returnKeyType="search" />
          {text ? <IconButton name="xmark.circle.fill" size={18} color={theme.colors.textSecondary} label="Clear search" onPress={() => setText('')} /> : null}
        </View>
        <FlatList
          data={artists}
          extraData={chosen}
          numColumns={COLS}
          keyExtractor={(a) => a.id}
          style={styles.fill}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          onEndReachedThreshold={0.5}
          onEndReached={() => query && search.hasNextPage && !search.isFetchingNextPage && void search.fetchNextPage()}
          renderItem={({ item }) => <Face artist={item} size={face} on={chosen.has(item.id)} onPress={() => toggle(item)} />}
          ListEmptyComponent={
            source.isLoading ? (
              <View style={styles.skel}>
                {Array.from({ length: 9 }, (_, i) => (
                  <Skeleton key={i} width={face} height={face} radius={face / 2} />
                ))}
              </View>
            ) : source.isError ? (
              <ErrorState message={query ? 'Search failed' : 'Could not load artists'} onRetry={() => void source.refetch()} />
            ) : (
              <EmptyState icon="magnifyingglass" title={query ? `No artists for "${query}"` : 'Search for artists you like'} />
            )
          }
        />
        <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, theme.spacing.lg) }]}>
          <Pressable style={({ pressed }) => [styles.btn, pressed && styles.pressed]} onPress={done} accessibilityRole="button" accessibilityLabel={label}>
            <Text style={styles.btnText}>{label}</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const RING = 3;

function Face({ artist, size, on, onPress }: { artist: Artist; size: number; on: boolean; onPress: () => void }) {
  return (
    <Pressable style={({ pressed }) => [{ width: size }, pressed && styles.pressed]} onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={artist.name}>
      <View style={[styles.ring, { width: size, height: size }, on && styles.ringOn]}>
        <Artwork art={artist.artwork} size={size - 4 * RING} round />
        {on ? (
          <View style={styles.tick}>
            <Icon name="checkmark" size={14} tintColor="#000" />
          </View>
        ) : null}
      </View>
      <Text style={styles.name} numberOfLines={1}>
        {artist.name}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  fill: { flex: 1 },
  bar: { height: 56, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  title: { flex: 1, color: theme.colors.text, ...theme.typography.title },
  lead: { color: theme.colors.textSecondary, ...theme.typography.body, paddingHorizontal: theme.spacing.lg },
  field: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, height: 48, marginTop: theme.spacing.lg, marginHorizontal: theme.spacing.lg, paddingHorizontal: theme.spacing.lg, borderRadius: 24, backgroundColor: '#363636' },
  input: { flex: 1, color: theme.colors.text, ...theme.typography.bodyLarge, lineHeight: undefined },
  grid: { paddingVertical: theme.spacing.xl, gap: theme.spacing.xl },
  row: { gap: theme.spacing.lg, paddingHorizontal: theme.spacing.lg },
  skel: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.lg, rowGap: 54, paddingHorizontal: theme.spacing.lg },
  ring: { borderRadius: theme.radii.full, borderWidth: RING, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  ringOn: { borderColor: theme.colors.accent },
  tick: { position: 'absolute', right: 2, bottom: 2, width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: theme.colors.background, backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center' },
  name: { color: theme.colors.text, ...theme.typography.body, textAlign: 'center', marginTop: theme.spacing.sm },
  foot: { paddingTop: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.accent },
  btnText: { color: '#000', ...theme.typography.heading },
  pressed: { opacity: 0.7 },
}));
