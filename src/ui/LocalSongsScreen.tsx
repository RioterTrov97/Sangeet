import { useMemo } from 'react';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { useLocalTracks } from '../local';
import { importSongsFromFiles } from '../local/import';
import { playTracks } from '../player';
import type { Track } from '../youtube/models';
import { Header, Screen, useScreenTop } from './Layout';
import { playSong } from './playSong';
import { AnimatedFlashList, useScrollY } from './scroll';
import { EmptyState } from './States';
import { TrackRow } from './TrackRow';
import { DEVICE, EMPTY_BODY, ON_THIS_DEVICE } from '../local/wording';
import { Pill, PlayBar } from './Controls';
import { layout } from './theme';

type Row = { type: 'playbar' } | { type: 'import' } | { type: 'song'; track: Track };

const SOURCE = 'device';

/** Songs from this device: imported from Files (iPhone, also dropped into On My iPhone > Sangeet > Music) or picked with the document picker (Android). */
export function LocalSongsScreen() {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  const songs = useLocalTracks();
  const rows = useMemo<Row[]>(() => (songs.length ? [{ type: 'playbar' }, { type: 'import' }, ...songs.map((track) => ({ type: 'song' as const, track }))] : []), [songs]);

  return (
    <Screen top="header" mini>
      <AnimatedFlashList
        data={rows}
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[styles.content, { paddingTop: topInset + layout.heroGap }]}
        keyExtractor={(r: Row, i: number) => (r.type === 'song' ? r.track.id : `${r.type}-${i}`)}
        getItemType={(r: Row) => r.type}
        ListEmptyComponent={
          <EmptyState
            art="rows"
            icon="iphone"
            tone="downloads"
            title={`No songs from this ${DEVICE} yet`}
            body={EMPTY_BODY}
            action={{ label: 'Import songs', onPress: () => void importSongsFromFiles() }}
          />
        }
        renderItem={({ item: r }: { item: Row }) => {
          if (r.type === 'playbar') return <PlayBar onPlay={(shuffle) => void playTracks(songs, 0, { source: SOURCE, sourceName: ON_THIS_DEVICE, shuffle })} />;
          if (r.type === 'import') return <View style={styles.import}><Pill icon="square.and.arrow.down" label="Import songs" onPress={() => void importSongsFromFiles()} /></View>;
          return <TrackRow track={r.track} onPress={() => playSong(songs, Math.max(0, songs.findIndex((t) => t.id === r.track.id)), { source: SOURCE })} />;
        }}
      />
      <Header title={ON_THIS_DEVICE} scrollY={scrollY} back inline />
    </Screen>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: { paddingBottom: theme.spacing.xxl },
  import: { flexDirection: 'row', paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
}));
