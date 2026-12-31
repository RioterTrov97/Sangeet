import { Image } from 'expo-image';
import { useMemo } from 'react';
import { Pressable, Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { StyleSheet } from 'react-native-unistyles';

import { prefetchMood, useMoodArt } from '../search/moodArt';
import type { Mood } from '../youtube/api';
import { Icon } from './Icon';
import { moodIcon, tileShapes } from './moodTileArt';
import { tileColor } from './palette/tiles';

/** The soft blobs behind a mood's name. */
export function MoodShapes({ title, color }: { title: string; color: string }) {
  const shapes = useMemo(() => tileShapes(title, color), [title, color]);
  return (
    <Svg style={StyleSheet.absoluteFill} viewBox="0 0 100 80" preserveAspectRatio="xMidYMid slice" pointerEvents="none">
      {shapes.map((sh, i) => (
        <Path key={i} d={sh.d} fill={sh.fill} fillOpacity={sh.opacity} />
      ))}
    </Svg>
  );
}

/** Coloured tile of a mood / genre page (Search, and genres on Discover). */
export function MoodTile({ mood, onPress }: { mood: Mood; onPress: () => void }) {
  // The picture is saved on the device and filled in one page at a time (loadMoodArt), never 35 fetches at once.
  const url = useMoodArt(mood.params);
  const color = tileColor(mood.title, mood.color);
  return (
    <Pressable style={[styles.mood, { backgroundColor: color }]} onPressIn={() => prefetchMood(mood.params)} onPress={onPress} accessibilityRole="button" accessibilityLabel={`Browse ${mood.title}`}>
      <MoodShapes title={mood.title} color={color} />
      <Icon name={moodIcon(mood.title) as never} size={18} tintColor="rgba(255,255,255,0.85)" style={styles.moodIcon} />
      <Text style={styles.moodText} numberOfLines={2}>
        {mood.title}
      </Text>
      {url ? <Image source={{ uri: url }} style={styles.moodArt} contentFit="cover" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  mood: { width: '47.5%', aspectRatio: 1.6, borderRadius: theme.radii.md, padding: 14, overflow: 'hidden', justifyContent: 'space-between' },
  moodIcon: { width: 18, height: 18 },
  moodText: { color: '#fff', ...theme.typography.title, fontWeight: '800', fontSize: 20, lineHeight: 24, maxWidth: '75%' },
  moodArt: { position: 'absolute', right: -14, bottom: -10, width: 72, height: 72, borderRadius: 6, transform: [{ rotate: '25deg' }], shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
}));
