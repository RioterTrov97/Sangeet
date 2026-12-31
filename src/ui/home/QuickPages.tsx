import { FlatList, useWindowDimensions, View } from 'react-native';

import { playTracks } from '../../player';
import type { Track } from '../../youtube/models';
import { SectionTitle } from '../Layout';
import { playSong } from '../playSong';
import { TrackRow } from '../TrackRow';

const PER_PAGE = 4;

/** Songs in sideways pages of four rows, the next page peeking in from the right. Leads For you, and some moods use it. */
export function QuickPages({ title, tracks, source, first }: { title: string; tracks: Track[]; source: string; /** Leads its tab. */ first?: boolean }) {
  const { width } = useWindowDimensions();
  const pageW = Math.round(width * 0.88);
  if (!tracks.length) return null;
  const pages = Array.from({ length: Math.ceil(tracks.length / PER_PAGE) }, (_, i) => tracks.slice(i * PER_PAGE, (i + 1) * PER_PAGE));
  const opts = { source, sourceName: title };
  return (
    <View>
      <SectionTitle first={first} title={title} action="Play all" onAction={() => void playTracks(tracks, 0, opts)} />
      <FlatList
        key={title} // another mood starts at its first page
        horizontal
        data={pages}
        keyExtractor={(p) => p[0].id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={pageW}
        decelerationRate="fast"
        renderItem={({ item: page, index }) => (
          <View style={{ width: pageW }}>
            {page.map((t, i) => (
              <TrackRow key={t.id} track={t} showDuration={false} onPress={() => playSong(tracks, index * PER_PAGE + i, opts)} />
            ))}
          </View>
        )}
      />
    </View>
  );
}
