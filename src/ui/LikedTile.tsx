import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet } from 'react-native';

import { Icon } from './Icon';

/** The purple heart cover of Liked Songs. */
export function LikedTile({ size, count }: { size: number; count: number }) {
  return (
    <LinearGradient colors={['#4500F5', '#8E8CF5']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.art, { width: size, height: size }]}>
      <Icon name="heart.fill" size={size * 0.4} tintColor="#fff" accessibilityLabel={`${count} liked songs`} />
    </LinearGradient>
  );
}

const styles = StyleSheet.create({ art: { borderRadius: 4, alignItems: 'center', justifyContent: 'center' } });
