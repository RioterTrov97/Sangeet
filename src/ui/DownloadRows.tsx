import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { autoCachedTracks, useAutoCache } from '../downloads/autoCache';
import { downloadedCollections, downloadedTracks, singleDownloadIds, useDownloads, type DownloadGroup } from '../downloads/manager';
import type { DownloadsData } from '../downloads/view';
import type { Track } from '../youtube/models';
import { Artwork } from './Artwork';
import { Icon } from './Icon';
import { LikedTile } from './LikedTile';
import { go } from './nav';

/** Everything saved on this device, re-read when a download or the automatic storage changes. */
export function useDownloadsData(): DownloadsData {
  const rev = useDownloads((s) => s.rev);
  const autoIds = useAutoCache((s) => s.ids);
  return useMemo(
    () => ({ songs: downloadedTracks(), singles: singleDownloadIds(), groups: downloadedCollections(), auto: autoCachedTracks() }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [rev, autoIds],
  );
}

export const downloadedCollectionOf = (kind: string, id: string): DownloadGroup | undefined => downloadedCollections().find((g) => g.kind === kind && g.id === id);
export const groupLabel = (g: Pick<DownloadGroup, 'kind'>): string => (g.kind === 'album' ? 'Album' : g.kind === 'mix' ? 'Mix' : 'Playlist');
export const songCount = (n: number): string => `${n} song${n === 1 ? '' : 's'}`;
export const openDownloadGroup = (g: Pick<DownloadGroup, 'kind' | 'id'>) => go({ pathname: '/downloaded', params: { kind: g.kind, id: g.id } });

export function GroupArt({ group, first, size }: { group: DownloadGroup; first?: Track; size: number }) {
  return group.kind === 'liked' ? <LikedTile size={size} count={group.trackIds.length} /> : <Artwork art={first?.artwork ?? []} size={size} />;
}

/** A downloaded playlist, album or mix; opens its songs on this device. */
export function DownloadGroupRow({ group, first }: { group: DownloadGroup; first?: Track }) {
  const { theme } = useUnistyles();
  const sub = `${groupLabel(group)} • ${songCount(group.trackIds.length)}`;
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={() => openDownloadGroup(group)} accessibilityRole="button" accessibilityLabel={`${group.name}, ${sub}, downloaded`}>
      <GroupArt group={group} first={first} size={56} />
      <View style={styles.text}>
        <Text style={styles.title} numberOfLines={1}>{group.name}</Text>
        <View style={styles.subRow}>
          <Icon name="arrow.down.circle.fill" size={13} tintColor={theme.colors.accent} />
          <Text style={styles.sub} numberOfLines={1}>{sub}</Text>
        </View>
      </View>
      <Icon name="chevron.right" size={14} tintColor={theme.colors.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  pressed: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  text: { flex: 1 },
  title: { color: theme.colors.text, ...theme.typography.bodyLarge },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs },
  sub: { flexShrink: 1, color: theme.colors.textSecondary, ...theme.typography.body },
}));
