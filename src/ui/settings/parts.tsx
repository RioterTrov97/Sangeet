import type { SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { IconButton } from '../Controls';
import { Icon } from '../Icon';
import { Header, Screen, SectionTitle, useScreenTop } from '../Layout';
import { useScrollY } from '../scroll';
import { openActionSheet } from '../sheet';

/** A Settings page: the shared inline header over one scrolling column. */
export function SettingsPage({ title, children }: { title: string; children: ReactNode }) {
  const { scrollY, onScroll } = useScrollY();
  const topInset = useScreenTop('header');
  return (
    <Screen top="header" mini>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, { paddingTop: topInset }]}>
        {children}
      </Animated.ScrollView>
      <Header title={title} scrollY={scrollY} back inline />
    </Screen>
  );
}

/** A titled group of rows with an optional explanation under them. */
export function Group({ title, first, note, children }: { title?: string; first?: boolean; note?: string; children?: ReactNode }) {
  return (
    <View>
      {title ? <SectionTitle title={title} first={first} /> : null}
      {children}
      {note ? <Note>{note}</Note> : null}
    </View>
  );
}

export const Note = ({ children }: { children: ReactNode }) => <Text style={styles.note}>{children}</Text>;

/** Opens another page; shows its current value. */
export function NavRow({ icon, label, value, onPress }: { icon: SFSymbol; label: string; value?: string; onPress: () => void }) {
  const { theme } = useUnistyles();
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityValue={value ? { text: value } : undefined}>
      <Icon name={icon} size={22} tintColor={theme.colors.textSecondary} style={styles.icon} />
      <Text style={styles.label}>{label}</Text>
      {value ? <Text style={styles.value} numberOfLines={1}>{value}</Text> : null}
      <Icon name="chevron.right" size={14} tintColor={theme.colors.textTertiary} />
    </Pressable>
  );
}

export type Option<T> = { value: T; label: string };

/** One choice out of a few: shows the current one and opens the shared bottom sheet to change it. */
export function ChoiceRow<T>({ label, sheetTitle = label, sheetSub, options, value, onPick }: { label: string; sheetTitle?: string; sheetSub?: string; options: readonly Option<T>[]; value: T; onPick: (v: T) => void }) {
  const { theme } = useUnistyles();
  const current = options.find((o) => o.value === value)?.label ?? '';
  const open = () =>
    openActionSheet({
      header: { title: sheetTitle, subtitle: sheetSub },
      actions: options.map((o) => ({ id: o.label, label: o.label, checked: o.value === value, onPress: () => onPick(o.value) })),
    });
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={open} accessibilityRole="button" accessibilityLabel={sheetSub ? `${sheetTitle}, ${sheetSub}` : sheetTitle} accessibilityValue={{ text: current }}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value} numberOfLines={1}>{current}</Text>
      <Icon name="chevron.up.chevron.down" size={14} tintColor={theme.colors.textTertiary} />
    </Pressable>
  );
}

export function SwitchRow({ label, sub, value, onChange, children }: { label: string; sub?: string; value: boolean; onChange: (v: boolean) => void; /** Extra controls before the switch. */ children?: ReactNode }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.row}>
      <View style={styles.labelBox}>
        <Text style={styles.labelText}>{label}</Text>
        {sub ? <Text style={styles.sub}>{sub}</Text> : null}
      </View>
      {children}
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} trackColor={{ true: theme.colors.accent }} />
    </View>
  );
}

/** Runs something; red when it removes data or signs out. */
export function ActionRow({ label, danger, onPress }: { label: string; danger?: boolean; onPress: () => void }) {
  const { theme } = useUnistyles();
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={[styles.label, danger && { color: theme.colors.error }]}>{label}</Text>
    </Pressable>
  );
}

export function StepperRow({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  const step = (d: number) => onChange(Math.min(max, Math.max(min, value + d)));
  return (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={styles.stepper}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: String(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? 1 : -1)}>
        <IconButton name="minus" size={18} label={`Fewer: ${label}`} onPress={() => step(-1)} style={[styles.stepBtn, value <= min && styles.dim]} />
        <Text style={styles.stepValue}>{value}</Text>
        <IconButton name="plus" size={18} label={`More: ${label}`} onPress={() => step(1)} style={[styles.stepBtn, value >= max && styles.dim]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  content: { paddingBottom: theme.spacing.xxl },
  pressed: { opacity: 0.6 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  icon: { width: 24, height: 24 },
  label: { flex: 1, color: theme.colors.text, ...theme.typography.bodyLarge },
  labelBox: { flex: 1 },
  labelText: { color: theme.colors.text, ...theme.typography.bodyLarge },
  value: { flexShrink: 1, maxWidth: '55%', color: theme.colors.textSecondary, ...theme.typography.body },
  sub: { color: theme.colors.textSecondary, ...theme.typography.caption },
  note: { color: theme.colors.textSecondary, ...theme.typography.body, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.xs },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  stepBtn: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.surfaceElevated },
  stepValue: { minWidth: 24, textAlign: 'center', color: theme.colors.text, ...theme.typography.heading },
  dim: { opacity: 0.3 },
}));
