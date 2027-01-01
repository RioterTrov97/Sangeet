import type { SFSymbol } from 'expo-symbols';
import { Icon } from './Icon';
import { Touch } from './Touch';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

export function IconButton({ name, size = 22, color, label, onPress, style, active }: { name: SFSymbol; size?: number; color?: string; label: string; onPress?: () => void; style?: StyleProp<ViewStyle>; active?: boolean }) {
  const { theme } = useUnistyles();
  return (
    <Pressable hitSlop={12} onPress={onPress} style={({ pressed }) => [style, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={label} accessibilityState={active === undefined ? undefined : { selected: active }}>
      <Icon name={name} size={size} tintColor={color ?? (active ? theme.colors.accent : theme.colors.text)} fallback={<Text style={{ color: theme.colors.text }}>•</Text>} />
    </Pressable>
  );
}

/** Round button of every title row (back, search, more, ...): the same size as the account avatar. */
export function HeaderButton({ name, label, onPress, active }: { name: SFSymbol; label: string; onPress: () => void; active?: boolean }) {
  const { theme } = useUnistyles();
  return (
    <Pressable hitSlop={4} style={({ pressed }) => [styles.round, active && styles.chipOn, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={active === undefined ? undefined : { selected: active }}>
      <Icon name={name} size={18} tintColor={active ? '#000' : theme.colors.text} />
    </Pressable>
  );
}

/** Circular play/pause button (accent green by default; pass `fill`/`iconColor` for the palette or white variants). */
export function PlayButton({ playing, size = 56, onPress, label, fill, iconColor = '#000' }: { playing?: boolean; size?: number; onPress: () => void; label?: string; fill?: string; iconColor?: string }) {
  return (
    <Touch
      onPress={onPress}
      accessibilityLabel={label ?? (playing ? 'Pause' : 'Play')}
      style={[styles.play, fill ? { backgroundColor: fill } : null, { width: size, height: size, borderRadius: size / 2 }]}>
      <Icon name={playing ? 'pause.fill' : 'play.fill'} size={size * 0.45} tintColor={iconColor} />
    </Touch>
  );
}

/** One choice of a set (filters, periods). Actions are a `Pill`. */
export function Chip({ label, selected, onPress, clear }: { label: string; selected?: boolean; /** On a coloured card. */ clear?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.chip, clear && styles.clear, selected && styles.chipOn, pressed && styles.pressed]} accessibilityRole="button" accessibilityState={{ selected: !!selected }} accessibilityLabel={`Filter ${label}`}>
      <Text style={[styles.chipText, selected && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

/** Chips in a row that scrolls sideways; sits under the title as a header's `bar`. */
export function ChipRow({ children }: { children: ReactNode }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.chipRow}>
      {children}
    </ScrollView>
  );
}

/** Line between two groups of chips. */
export const ChipDivider = () => <View style={styles.divider} />;

/** Small labelled action (Import, Sort, Remove, ...), as tall as a chip. */
export function Pill({ icon, label, a11y, onPress, clear }: { icon?: SFSymbol; label: string; /** Read instead of the label. */ a11y?: string; onPress: () => void; /** On a coloured background. */ clear?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [styles.pill, clear && styles.clear, pressed && styles.pressed]} hitSlop={4} onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y ?? label}>
      {icon ? <Icon name={icon} size={16} tintColor="#fff" /> : null}
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

/** Play and Shuffle side by side, above a list of songs. */
export function PlayBar({ onPlay }: { onPlay: (shuffle: boolean) => void }) {
  return (
    <View style={styles.playbar}>
      <Pressable style={({ pressed }) => [styles.big, styles.bigOn, pressed && styles.pressed]} onPress={() => onPlay(false)} accessibilityRole="button" accessibilityLabel="Play">
        <Icon name="play.fill" size={16} tintColor="#000" />
        <Text style={[styles.bigText, styles.bigTextOn]}>Play</Text>
      </Pressable>
      <Pressable style={({ pressed }) => [styles.big, pressed && styles.pressed]} onPress={() => onPlay(true)} accessibilityRole="button" accessibilityLabel="Shuffle">
        <Icon name="shuffle" size={16} tintColor="#fff" />
        <Text style={styles.bigText}>Shuffle</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  play: { backgroundColor: theme.colors.accent, alignItems: 'center', justifyContent: 'center' },
  chip: { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm, borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceElevated },
  chipRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg },
  divider: { width: 1, height: 20, backgroundColor: '#4A4A4A' },
  round: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceHigh },
  pill: { height: 36, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceElevated },
  clear: { backgroundColor: 'rgba(255,255,255,0.14)' },
  pressed: { opacity: 0.7 },
  playbar: { flexDirection: 'row', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  big: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.sm, height: 44, borderRadius: 22, backgroundColor: theme.colors.surfaceElevated },
  bigOn: { backgroundColor: '#fff' },
  bigText: { color: theme.colors.text, ...theme.typography.heading },
  bigTextOn: { color: '#000' },
  chipOn: { backgroundColor: theme.colors.accent },
  chipText: { color: theme.colors.text, ...theme.typography.body },
  chipTextOn: { color: '#000', fontFamily: theme.typography.heading.fontFamily },
}));
