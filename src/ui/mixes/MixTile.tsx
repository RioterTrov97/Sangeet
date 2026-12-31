import type { SFSymbol } from 'expo-symbols';
import { View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { DAY_PARTS } from '../../mixes/pick';
import { Icon } from '../Icon';

const TILES: Record<string, { icon: SFSymbol; color: string }> = {
  'all': { icon: 'square.stack.fill', color: '#17402F' },
  'most-played': { icon: 'chart.bar.fill', color: '#0F6B45' },
  'timed': { icon: 'timer', color: '#17402F' },
  'time-of-day': { icon: 'sun.max.fill', color: '#7A4A12' },
  'night': { icon: 'moon.fill', color: '#27356B' },
  'forgotten': { icon: 'clock.arrow.circlepath', color: '#5B3A8C' },
  'liked-not-lately': { icon: 'heart.fill', color: '#4500F5' },
  'new-to-you': { icon: 'sparkles', color: '#1F5673' },
  'skipped': { icon: 'forward.fill', color: '#3A3A3A' },
};

/** Coloured cover of a mix. `title` picks the sun or the moon for the time-of-day mix. */
export function MixTile({ id, title, size }: { id: string; title?: string; size: number }) {
  const night = id === 'time-of-day' && !!title && (title.endsWith(DAY_PARTS[0]) || title.endsWith(DAY_PARTS[3]));
  const t = TILES[night ? 'night' : id] ?? TILES.all;
  return (
    <View style={[styles.tile, { width: size, height: size, backgroundColor: t.color }]}>
      <Icon name={t.icon} size={size * 0.42} tintColor="#fff" />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({ tile: { borderRadius: theme.radii.sm, alignItems: 'center', justifyContent: 'center' } }));
