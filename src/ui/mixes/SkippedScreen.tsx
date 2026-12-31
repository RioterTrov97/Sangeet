import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { isLiked, removeFromLocalPlaylist, toggleLike } from '../../library/store';
import { skippedPlaces } from '../../mixes';
import { showNotice } from '../../util/notice';
import type { Track } from '../../youtube/models';
import { Artwork } from '../Artwork';
import { Header, Screen, useScreenTop } from '../Layout';
import { playSong } from '../playSong';
import { AnimatedFlashList, useScrollY } from '../scroll';
import { EmptyState } from '../States';
import { useBuilt } from './useMixes';

type Row = { track: Track; skips: number; starts: number; /** Playlist id; none = Liked Songs. */ playlistId?: string; place: string };

const remove = (r: Row) => {
  if (r.playlistId) removeFromLocalPlaylist(r.playlistId, r.track.id);
  else if (isLiked(r.track.id)) toggleLike(r.track);
  showNotice(`Removed "${r.track.title}" from ${r.place}`);
};

/** Songs that are nearly always skipped, once for each playlist they are in. Only the Remove button changes anything. */
export function SkippedScreen() {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const rows = useBuilt<Row[]>(() =>
    skippedPlaces().flatMap(({ track, skips, starts, liked, playlists }) => [
      ...(liked ? [{ track, skips, starts, place: 'Liked Songs' }] : []),
      ...playlists.map((p) => ({ track, skips, starts, playlistId: p.id, place: p.name })),
    ]),
  );
  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={rows}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyExtractor={(r: Row) => `${r.track.id}-${r.playlistId ?? 'liked'}`}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={[styles.head, { paddingTop: topInset }]}>
            {rows.length ? <Text style={styles.note}>Nothing is removed unless you choose to. Remove takes the song out of that playlist only.</Text> : null}
          </View>
        }
        ListEmptyComponent={<EmptyState icon="checkmark.circle.fill" title="All tidy" body="No song in your playlists is skipped again and again." />}
        renderItem={({ item: r }: { item: Row }) => (
          <Pressable style={styles.row} onPress={() => playSong([r.track], 0, { source: 'mix:skipped' })} accessibilityRole="button" accessibilityLabel={`${r.track.title}, in ${r.place}, skipped ${r.skips} of ${r.starts} times`}>
            <Artwork art={r.track.artwork} size={48} />
            <View style={styles.flex}>
              <Text style={styles.title} numberOfLines={1}>{r.track.title}</Text>
              <Text style={styles.sub} numberOfLines={2}>{`In ${r.place} • skipped ${r.skips} of ${r.starts} times`}</Text>
            </View>
            <Pressable style={styles.btn} hitSlop={6} onPress={() => remove(r)} accessibilityRole="button" accessibilityLabel={`Remove ${r.track.title} from ${r.place}`}>
              <Text style={styles.btnText}>Remove</Text>
            </Pressable>
          </Pressable>
        )}
      />
      <Header title="Songs you keep skipping" scrollY={scrollY} back inline />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  list: { paddingBottom: theme.spacing.xl },
  head: { paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  note: { color: theme.colors.textSecondary, ...theme.typography.body },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  flex: { flex: 1 },
  title: { color: theme.colors.text, ...theme.typography.bodyLarge },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
  btn: { height: 36, justifyContent: 'center', paddingHorizontal: theme.spacing.lg, borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceElevated },
  btnText: { color: theme.colors.text, ...theme.typography.body },
}));
