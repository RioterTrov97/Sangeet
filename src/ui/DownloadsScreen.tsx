import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { clearAutoCache, useAutoCache } from '../downloads/autoCache';
import { autoUsage } from '../downloads/format';
import { removeAllDownloads, type DownloadGroup } from '../downloads/manager';
import { useDownloadSettings } from '../downloads/settings';
import { downloadsPlayList, downloadsShown, downloadViews, type DownloadView } from '../downloads/view';
import { playTracks } from '../player';
import { playSong } from './playSong';
import type { Track } from '../youtube/models';
import { Chip, ChipRow, HeaderButton, PlayButton } from './Controls';
import { tap } from './haptic';
import { DownloadGroupRow, songCount, useDownloadsData } from './DownloadRows';
import { confirmAction, openActionSheet } from './sheet';
import { Header, Screen, SectionTitle, useTabTop } from './Layout';
import { AnimatedFlashList, useScrollY } from './scroll';
import { EmptyState } from './States';
import { TrackRow } from './TrackRow';
import { SearchField } from './SearchField';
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

  const openMenu = () =>
    openActionSheet({
      header: { title: 'Downloads', subtitle: 'Songs saved on this device' },
      actions: [
        confirmAction({ id: 'clearauto', label: 'Clear saved automatically', icon: 'arrow.down.circle', destructive: false, title: 'Clear automatically saved songs?', text: 'They are removed from this device and stream again next time. Songs you downloaded yourself are kept.', confirmLabel: 'Clear', onConfirm: clearAutoCache }),
        confirmAction({ id: 'removeall', label: 'Remove all downloads', icon: 'trash', title: 'Remove all downloads?', text: 'Every song, album and playlist you downloaded is deleted from this device. This cannot be undone.', confirmLabel: 'Remove all', onConfirm: removeAllDownloads }),
      ],
    });
  const topInset = useTabTop(any, views.length > 0);

  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={rows}
        keyboardShouldPersistTaps="handled"
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: topInset }]}
        keyExtractor={(r: Row, i: number) => (r.type === 'song' ? `${r.key}-${r.track.id}` : r.type === 'group' ? `g-${r.group.kind}-${r.group.id}` : `${r.type}-${i}`)}
        getItemType={(r: Row) => r.type}
        ListEmptyComponent={any ? <EmptyState icon="magnifyingglass" title={`No downloads match "${q}"`} body="Searches the songs, playlists and albums saved on this device." /> : <EmptyState art="rows" icon="arrow.down.circle" tone="downloads" title="No downloads yet" body="Download songs and albums to listen without a connection." action={{ label: 'Browse music', onPress: () => router.navigate('/(tabs)/search' as never) }} />}
        renderItem={({ item: r, index }: { item: Row; index: number }) => {
          if (r.type === 'header') return <SectionTitle title={r.title} note={r.sub} first={index === 0} />;
          if (r.type === 'group') return <DownloadGroupRow group={r.group} first={r.first} />;
          return <TrackRow track={r.track} onPress={() => playSong(r.list, Math.max(0, r.list.findIndex((t) => t.id === r.track.id)), { source: 'downloads' })} />;
        }}
      />
      <Header
        title="Downloads"
        scrollY={scrollY}
        back
        inline
        bar={
          any ? (
            <View style={styles.search}>
              <SearchField value={query} onChange={setQuery} placeholder="Search downloads" />
            </View>
          ) : undefined
        }
        chips={
          views.length ? (
            <ChipRow>
              {views.map((v) => (
                <Chip key={v.key} label={v.label} selected={view === v.key} onPress={() => setView(v.key)} />
              ))}
            </ChipRow>
          ) : undefined
        }
        right={
          <>
            {playable.length > 1 ? <HeaderButton name="shuffle" label="Shuffle downloads" onPress={() => playAll(true)} /> : null}
            <HeaderButton name="ellipsis" label="More options for downloads" onPress={openMenu} />
            {playable.length ? <PlayButton size={36} label="Play downloads" onPress={() => playAll(false)} /> : null}
          </>
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  search: { flexDirection: 'row', paddingHorizontal: theme.spacing.lg },
  content: { paddingBottom: theme.spacing.xxl },
}));
