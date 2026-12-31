import { router, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { fmtBytes } from '../downloads/format';
import { downloadedTracks, removeGroupDownload, useDownloads, type GroupInfo } from '../downloads/manager';
import { useLibraryStore } from '../library/store';
import { setMixOffline } from '../mixes';
import { playTracks } from '../player';
import { showNotice } from '../util/notice';
import type { Track } from '../youtube/models';
import { IconButton, PlayButton } from './Controls';
import { downloadedCollectionOf, GroupArt, groupLabel, songCount } from './DownloadRows';
import { tap } from './haptic';
import { Header, Screen, useScreenTop } from './Layout';
import { openAlbum, openPlaylist } from './nav';
import { playSong } from './playSong';
import { AnimatedFlashList, useScrollY } from './scroll';
import { confirmSheet } from './sheet';
import { EmptyState } from './States';
import { layout } from './theme';
import { TrackRow } from './TrackRow';

/** One downloaded playlist, album or mix: only its songs that are on this device, in order. Works offline. */
export function DownloadedScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: GroupInfo['kind']; id: string }>();
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const rev = useDownloads((s) => s.rev);
  const playlists = useLibraryStore((s) => s.playlists);
  const { group, tracks, bytes } = useMemo(() => {
    const g = downloadedCollectionOf(kind, id);
    const byId = new Map(downloadedTracks().map((t) => [t.id, t]));
    const list = (g?.trackIds ?? []).flatMap((x) => (byId.has(x) ? [byId.get(x)!] : []));
    const rows = useDownloads.getState().byId;
    return { group: g, tracks: list, bytes: list.reduce((n, t) => n + (rows[t.id]?.bytes ?? 0), 0) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, id, rev]);

  if (!group || !tracks.length)
    return (
      <Screen top="header">
        <Header title="" scrollY={scrollY} back />
        <EmptyState icon="arrow.down.circle" title="Nothing downloaded here" body="These songs are no longer on this device." action={{ label: 'Open Downloads', onPress: () => router.replace('/downloads') }} />
      </Screen>
    );

  const localId = id.startsWith('local:') ? id.slice(6) : undefined;
  const openFull =
    kind === 'album' ? () => openAlbum(id)
    : kind === 'liked' ? () => router.push('/liked')
    : kind === 'mix' ? () => router.push({ pathname: '/mixes/[id]', params: { id } })
    : localId ? (playlists.some((p) => p.id === localId) ? () => router.push({ pathname: '/local/[id]', params: { id: localId } }) : undefined)
    : () => openPlaylist(id);
  const label = groupLabel(group).toLowerCase();
  const play = { source: `downloaded:${kind}:${id}`, sourceName: group.name };
  const remove = () =>
    confirmSheet({
      title: `Remove "${group.name}" from this device?`,
      text: 'Songs that another download still needs are kept.',
      label: 'Remove download',
      onConfirm: () => {
        if (kind === 'mix') setMixOffline(id, false);
        const kept = removeGroupDownload({ kind, id });
        if (kept) showNotice(`${songCount(kept)} kept for your other downloads`);
        if (router.canGoBack()) router.back();
      },
    });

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
              <GroupArt group={group} first={tracks[0]} size={180} />
            </View>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>{group.name}</Text>
            <Text style={styles.meta}>{`Downloaded ${label} • ${songCount(tracks.length)} • ${fmtBytes(bytes)}`}</Text>
            <View style={styles.actions}>
              <Pill label="Remove" a11y={`Remove the download of ${group.name}`} onPress={remove} />
              {openFull ? <Pill label={`Open full ${label}`} onPress={openFull} /> : null}
              <View style={styles.flex} />
              <IconButton name="shuffle" size={24} label="Shuffle" onPress={() => (tap(), void playTracks(tracks, 0, { ...play, shuffle: true }))} />
              <PlayButton size={56} label="Play" onPress={() => (tap(), void playTracks(tracks, 0, play))} />
            </View>
          </View>
        }
        renderItem={({ item, index }: { item: Track; index: number }) => <TrackRow track={item} onPress={() => playSong(tracks, index, play)} />}
      />
      <Header title={group.name} scrollY={scrollY} back threshold={220} />
    </Screen>
  );
}

function Pill({ label, a11y, onPress }: { label: string; a11y?: string; onPress: () => void }) {
  return (
    <Pressable style={styles.pill} hitSlop={6} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? label}>
      <Text style={styles.pillText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  list: { paddingBottom: theme.spacing.xl },
  hero: { paddingHorizontal: theme.spacing.lg, gap: theme.spacing.xs, paddingBottom: theme.spacing.sm },
  art: { alignSelf: 'center' },
  title: { color: theme.colors.text, ...theme.typography.display, marginTop: theme.spacing.md },
  meta: { color: theme.colors.textSecondary, ...theme.typography.body },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginTop: theme.spacing.md },
  flex: { flex: 1 },
  pill: { height: 36, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceElevated },
  pillText: { color: theme.colors.text, ...theme.typography.body },
}));
