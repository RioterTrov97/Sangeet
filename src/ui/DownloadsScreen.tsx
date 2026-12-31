import { Icon } from './Icon';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { clearAutoCache, useAutoCache } from '../downloads/autoCache';
import { autoUsage } from '../downloads/format';
import { removeAllDownloads, type DownloadGroup } from '../downloads/manager';
import { useDownloadSettings } from '../downloads/settings';
import { downloadsPlayList, downloadsShown, downloadViews, type DownloadView } from '../downloads/view';
import { playTracks } from '../player';
import { playSong } from './playSong';
import type { Track } from '../youtube/models';
import { Chip, IconButton, PlayButton } from './Controls';
import { tap } from './haptic';
import { DownloadGroupRow, songCount, useDownloadsData } from './DownloadRows';
import { confirmAction, openActionSheet } from './sheet';
import { Header, Screen, useScreenTop } from './Layout';
import { AnimatedFlashList, useScrollY } from './scroll';
import { SearchField } from './SearchField';
import { EmptyState } from './States';
import { TrackRow } from './TrackRow';
import { router } from 'expo-router';

type Row =
  | { type: 'header'; title: string; sub?: string }
  | { type: 'group'; group: DownloadGroup; first?: Track }
  | { type: 'song'; track: Track; list: Track[]; key: string };

/**
 * Downloads: playlists and albums (each opens its songs on this device), songs downloaded on their own, and the songs saved
 * automatically as you play, with one search over all of them. The ⋯ menu clears either kind.
 */
export function DownloadsScreen() {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const { theme } = useUnistyles();
  const data = useDownloadsData();
  const autoBytes = useAutoCache((s) => s.bytes);
  const budget = useDownloadSettings((s) => s.autoCacheMb);
  const [picked, setView] = useState<DownloadView>('all');
  const [query, setQuery] = useState('');
  const q = query.trim();
  const views = useMemo(() => downloadViews(data), [data]);
  const view = views.some((v) => v.key === picked) ? picked : 'all'; // the last album was removed: back to All
  const any = data.songs.length + data.auto.length > 0;

  const shown = useMemo(() => downloadsShown(data, view, q), [data, view, q]);
  const playable = useMemo(() => downloadsPlayList(data, shown), [data, shown]);
  // Shuffle keeps the song it starts on first, so it starts on a random one.
  const playAll = (shuffle: boolean) => (tap(), void playTracks(playable, shuffle ? Math.floor(Math.random() * playable.length) : 0, { source: 'downloads', sourceName: 'Downloads', shuffle }));

  const rows = useMemo(() => {
    const byId = new Map(data.songs.map((t) => [t.id, t]));
    const songs = (key: string, list: Track[]) => list.map((track): Row => ({ type: 'song', track, list, key }));
    const section = (title: string, sub: string, list: Row[]): Row[] => (list.length ? [{ type: 'header', title, sub }, ...list] : []);
    const groupTitle = view === 'albums' ? 'Albums' : view === 'playlists' ? 'Playlists' : shown.groups.some((g) => g.kind === 'album') ? 'Playlists and albums' : 'Playlists';
    return [
      ...section(groupTitle, `${shown.groups.length}`, shown.groups.map((group): Row => ({ type: 'group', group, first: byId.get(group.trackIds[0]) }))),
      ...section('Songs', songCount(shown.songs.length), songs('manual', shown.songs)),
      ...section('Saved automatically', q ? songCount(shown.auto.length) : autoUsage(autoBytes, budget), songs('auto', shown.auto)),
    ];
  }, [data, shown, view, q, autoBytes, budget]);

  const menu = (
    <Pressable
      hitSlop={8}
      style={styles.more}
      onPress={() =>
        openActionSheet({
          header: { title: 'Downloads', subtitle: 'Songs saved on this device' },
          actions: [
            confirmAction({ id: 'clearauto', label: 'Clear saved automatically', icon: 'arrow.down.circle', destructive: false, title: 'Clear automatically saved songs?', text: 'They are removed from this device and stream again next time. Songs you downloaded yourself are kept.', confirmLabel: 'Clear', onConfirm: clearAutoCache }),
            confirmAction({ id: 'removeall', label: 'Remove all downloads', icon: 'trash', title: 'Remove all downloads?', text: 'Every song, album and playlist you downloaded is deleted from this device. This cannot be undone.', confirmLabel: 'Remove all', onConfirm: removeAllDownloads }),
          ],
        })
      }
      accessibilityRole="button"
      accessibilityLabel="More options for downloads">
      <Icon name="ellipsis.circle" size={24} tintColor={theme.colors.text} />
    </Pressable>
  );

  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={rows}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          any ? (
            <View style={styles.top}>
              <View style={styles.search}>
                <SearchField value={query} onChange={setQuery} placeholder="Search downloads" />
              </View>
              {views.length ? (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                  {views.map((v) => (
                    <Chip key={v.key} label={v.label} selected={view === v.key} onPress={() => setView(v.key)} />
                  ))}
                </ScrollView>
              ) : null}
            </View>
          ) : null
        }
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: topInset }]}
        keyExtractor={(r: Row, i: number) => (r.type === 'song' ? `${r.key}-${r.track.id}` : r.type === 'group' ? `g-${r.group.kind}-${r.group.id}` : `${r.type}-${i}`)}
        getItemType={(r: Row) => r.type}
        ListEmptyComponent={any ? <EmptyState icon="magnifyingglass" title={`No downloads match "${q}"`} body="Searches the songs, playlists and albums saved on this device." /> : <EmptyState art="rows" icon="arrow.down.circle" tone="downloads" title="No downloads yet" body="Download songs and albums to listen without a connection." action={{ label: 'Browse music', onPress: () => router.navigate('/(tabs)/search' as never) }} />}
        renderItem={({ item: r }: { item: Row }) => {
          if (r.type === 'header')
            return (
              <View style={styles.headRow}>
                <Text style={styles.head} accessibilityRole="header">{r.title}</Text>
                {r.sub ? <Text style={styles.headSub}>{r.sub}</Text> : null}
              </View>
            );
          if (r.type === 'group') return <DownloadGroupRow group={r.group} first={r.first} />;
          return <TrackRow track={r.track} onPress={() => playSong(r.list, Math.max(0, r.list.findIndex((t) => t.id === r.track.id)), { source: 'downloads' })} />;
        }}
      />
      <Header title="Downloads" scrollY={scrollY} back inline right={
        <View style={styles.actions}>
          {playable.length > 1 ? <IconButton name="shuffle" size={21} color={theme.colors.textSecondary} label="Shuffle downloads" onPress={() => playAll(true)} /> : null}
          {menu}
          {playable.length ? <PlayButton size={38} label="Play downloads" onPress={() => playAll(false)} /> : null}
        </View>
      } />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: { paddingBottom: theme.spacing.xxl },
  more: { padding: 2 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
  top: { gap: theme.spacing.md, paddingBottom: theme.spacing.sm },
  search: { flexDirection: 'row', paddingHorizontal: theme.spacing.lg },
  chips: { paddingHorizontal: theme.spacing.lg, gap: theme.spacing.sm },
  headRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing.sm, gap: 2 },
  head: { color: theme.colors.text, ...theme.typography.title },
  headSub: { color: theme.colors.textSecondary, ...theme.typography.body },
}));
