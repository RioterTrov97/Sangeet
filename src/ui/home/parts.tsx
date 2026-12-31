import { useEffect } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { logWarn } from '../../util/log';
import { CARD } from '../Layout';
import { Skeleton } from '../States';

/** Logs a failed shelf once, then the shelf hides itself. */
export function useLogOnce(failed: boolean, what: string, err: unknown) {
  const reason = err instanceof Error ? err.message : String(err);
  useEffect(() => {
    if (failed) logWarn('home', `${what} failed, hiding shelf: ${reason}`);
  }, [failed, what, reason]);
}

/** Height of a loaded shelf (title, cover, two text lines): the placeholder and the shelf swap without moving what is below. */
const SHELF_H = 32 + 28 + 12 + CARD.cover + 10 + 22 + 2 + 20;

export function ShelfSkeleton() {
  return (
    <View style={styles.skel}>
      <Skeleton width={160} height={22} />
      <View style={styles.skelCards}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={{ gap: 8 }}>
            <Skeleton width={CARD.cover} height={CARD.cover} />
            <Skeleton width={120} height={14} />
            <Skeleton width={80} height={12} />
          </View>
        ))}
      </View>
    </View>
  );
}

/** Title and `rows` track rows, as they show when loaded. */
export function SongsSkeleton({ rows = 4, under }: { rows?: number; /** Not the first thing on its tab: the usual gap above. */ under?: boolean }) {
  return (
    <View style={[styles.skelSongs, under && styles.skelUnder]}>
      <Skeleton width={160} height={22} style={{ marginBottom: 14 }} />
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={styles.skelTrack}>
          <Skeleton width={48} height={48} />
          <View style={{ gap: 8 }}>
            <Skeleton width={180} height={14} />
            <Skeleton width={110} height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  skel: { height: SHELF_H, paddingTop: theme.spacing.xxl, paddingHorizontal: theme.spacing.lg, gap: 18, overflow: 'hidden' },
  skelCards: { flexDirection: 'row', gap: theme.spacing.lg },
  skelSongs: { paddingTop: 11, paddingHorizontal: theme.spacing.lg },
  skelUnder: { paddingTop: 35 },
  skelTrack: { height: 64, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md },
}));
