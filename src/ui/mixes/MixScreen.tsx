import { useLocalSearchParams } from 'expo-router';

import { MostPlayedScreen } from './MostPlayedScreen';
import { SkippedScreen } from './SkippedScreen';
import { SongMixScreen } from './SongMixScreen';

/** One of Your Mixes, by id (src/mixes MixId). */
export function MixScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  if (id === 'most-played') return <MostPlayedScreen />;
  if (id === 'skipped') return <SkippedScreen />;
  return <SongMixScreen id={id} />;
}
