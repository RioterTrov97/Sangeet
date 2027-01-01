import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import type { Artwork as ArtworkModel } from '../youtube/models';
import { Artwork } from './Artwork';
import { HeaderButton } from './Controls';
import { Glass } from './Glass';
import { layout } from './theme';
import { Touch } from './Touch';
export { Screen, SheetScreen, useScreenTop } from './Screen';

/** Layer 1 of a header: the title row, the same on every page. Layer 2 (chips / search field) is `TAB_BAR_H` tall, with ~12 pt of air below. */
export const TAB_TITLE_H = layout.headerBar;
export const TAB_BAR_H = 60;
/** Chips below a search field: the same air under them as when they are layer 2. */
const TAB_CHIPS_H = 54;
/** Offset the scrolling content reserves at its top for <TabHeader> (or <Header inline>) with a `bar`, and with `chips` under it. */
export function useTabTop(hasBar: boolean, hasChips = false): number {
  return useUnistyles().rt.insets.top + TAB_TITLE_H + (hasBar ? TAB_BAR_H : 0) + (hasChips ? TAB_CHIPS_H : 0);
}

const goBack = () => (router.canGoBack() ? router.back() : router.navigate('/'));
const BackButton = () => <HeaderButton name="chevron.left" label="Back" onPress={goBack} />;

const SLIDE_MS = 220;
/** Scroll distance over which a header's glass fades in. */
const GLASS_FADE = 24;

/** The glass surface behind a header: invisible at rest, fades in with `scrollY` (0 -> GLASS_FADE px) and carries a hairline. */
function HeaderGlass({ scrollY, style }: { scrollY: SharedValue<number>; style: unknown }) {
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, GLASS_FADE], [0, 1], Extrapolation.CLAMP) }));
  return (
    <Animated.View style={[styles.glassWrap, style as object, fade]} pointerEvents="none">
      <Glass radius={0} style={StyleSheet.absoluteFill} intensity={60} tint="rgba(18,18,18,0.35)" />
      <View style={styles.hairline} />
    </Animated.View>
  );
}

/**
 * Detail-page bar, pinned under the status bar: back, a title and the page's actions. Transparent at rest; once content
 * scrolls under it a glass surface (status bar included) fades in. Hero pages show a small title that fades in once the hero
 * has scrolled off (`threshold`). List pages pass `inline`: the large title of the tabs beside a back button, and an optional
 * `bar` (chips, search field) under it; their content reserves `useTabTop(!!bar, !!chips)`.
 */
export function Header({ title, scrollY, back, right, threshold = 48, titleInset, inline, bar, chips }: { title: string; scrollY: SharedValue<number>; back?: boolean; right?: ReactNode; threshold?: number; /** Left margin for the title when a floating back button sits over the bar. */ titleInset?: number; /** Always-visible large title (plain list pages). */ inline?: boolean; /** Rows under the title, `inline` only (see TabHeader). */ bar?: ReactNode; chips?: ReactNode }) {
  const { rt } = useUnistyles();
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, threshold], [0, 1], Extrapolation.CLAMP) }));
  if (inline) return <TabHeader title={title} scrollY={scrollY} left={back ? <BackButton /> : null} right={right} bar={bar} chips={chips} pinned />;
  return (
    <>
      <HeaderGlass scrollY={scrollY} style={{ height: rt.insets.top + layout.headerBar }} />
      <View style={styles.header} pointerEvents="box-none">
        <View style={styles.headerRow}>
          {back ? <BackButton /> : null}
          <Animated.Text style={[styles.headerTitle, fade, titleInset ? { marginLeft: titleInset } : null]} numberOfLines={1} accessibilityRole="header">
            {title}
          </Animated.Text>
          {right ? <View style={styles.headerRight}>{right}</View> : null}
        </View>
      </View>
    </>
  );
}

/**
 * Two-layer header for the main tabs. Layer 1 (avatar, big title, page actions) scrolls away on the way down and returns as
 * soon as the user scrolls up. Layer 2 (`bar`: chips, search field) stays pinned under the status bar. Transparent at rest;
 * a glass surface behind both layers (and the status bar) fades in with scroll and shrinks to the status bar + layer 2 while
 * layer 1 is away. The list below must reserve `useTabTop(!!bar, !!chips)` at its top.
 */
export function TabHeader({ title, scrollY, left, right, bar, chips, pinned }: { title: string; scrollY: SharedValue<number>; left?: ReactNode; right?: ReactNode; bar?: ReactNode; /** Chips under a `bar` that is a search field. */ chips?: ReactNode; /** Layer 1 stays (it has the back button). */ pinned?: boolean }) {
  const { rt } = useUnistyles();
  const top = rt.insets.top;
  const barH = (bar ? TAB_BAR_H : 0) + (chips ? TAB_CHIPS_H : 0);
  const shown = useSharedValue(1);
  const lastY = useSharedValue(0);
  useAnimatedReaction(
    () => scrollY.value,
    (y) => {
      const dy = y - lastY.value;
      if (pinned || y <= TAB_TITLE_H) shown.value = 1;
      else if (dy > 6) shown.value = 0;
      else if (dy < -6) shown.value = 1;
      if (Math.abs(dy) > 6 || y <= TAB_TITLE_H) lastY.value = y;
    },
  );
  // 1 = title row visible, 0 = hidden; drives the glass height, the clip height and the row's slide together.
  const p = useDerivedValue(() => withTiming(shown.value, { duration: SLIDE_MS }));
  const glassH = useAnimatedStyle(() => ({ height: top + barH + p.value * TAB_TITLE_H }));
  const clip = useAnimatedStyle(() => ({ height: barH + p.value * TAB_TITLE_H }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: (p.value - 1) * TAB_TITLE_H }] }));
  return (
    <>
      <HeaderGlass scrollY={scrollY} style={glassH} />
      <Animated.View style={[styles.tabClip, { top }, clip]} pointerEvents="box-none">
        <Animated.View style={slide} pointerEvents="box-none">
          <View style={styles.tabTitleRow}>
            {left}
            <Text style={styles.large} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit={pinned} minimumFontScale={0.75}>
              {title}
            </Text>
            {right ? <View style={styles.headerRight}>{right}</View> : null}
          </View>
          {bar ? <View style={styles.tabBar}>{bar}</View> : null}
          {chips ? <View style={styles.tabChips} pointerEvents="box-none">{chips}</View> : null}
        </Animated.View>
      </Animated.View>
    </>
  );
}

/** Section title (+ optional action) used above shelves and lists. */
export function SectionTitle({ title, note, action, onAction, first }: { title: string; /** Plain text at the end of the row (a count, a size). */ note?: string; action?: string; onAction?: () => void; /** Directly under the header bar: no extra top gap. */ first?: boolean }) {
  return (
    <View style={[styles.sectionRow, first && styles.sectionFirst]}>
      <Text style={styles.section} accessibilityRole="header">
        {title}
      </Text>
      {note ? <Text style={styles.action}>{note}</Text> : null}
      {action ? (
        <Pressable onPress={onAction} hitSlop={12} accessibilityRole="button" accessibilityLabel={`${action}, ${title}`}>
          <Text style={styles.action}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Cover sizes of the horizontal shelves: squares, large squares, artist circles and 16:9 videos (their width). */
export const CARD = { cover: 156, large: 220, artist: 124, video: 240 } as const;

/** Square (or round, or 16:9) artwork with a title and a caption. */
export function Card({ art, cover, title, subtitle, size = CARD.cover, round, wide, onPress, onLongPress, label }: { art: ArtworkModel[]; /** Replaces the artwork (a playlist's 2x2 cover, the Liked Songs tile, ...). */ cover?: ReactNode; title: string; subtitle?: string; size?: number; round?: boolean; /** 16:9 artwork, `size` wide. */ wide?: boolean; onPress: () => void; /** Opens the item's action sheet. */ onLongPress?: () => void; label?: string }) {
  return (
    <Touch onPress={onPress} onLongPress={onLongPress} style={{ width: size }} accessibilityLabel={label ?? [title, subtitle].filter(Boolean).join(', ')}>
      {cover ?? <Artwork art={art} size={size} round={round} wide={wide} />}
      <Text style={[styles.cardTitle, round && styles.center]} numberOfLines={1}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.cardSub, round && styles.center]} numberOfLines={2}>
          {subtitle}
        </Text>
      ) : null}
    </Touch>
  );
}

/** Artwork-tinted gradient that fades into the page background. */
export function TintedBackground({ color, height = 380 }: { color: string; height?: number }) {
  return <LinearGradient colors={[color, '#121212']} style={[styles.tint, { height }]} pointerEvents="none" />;
}

const styles = StyleSheet.create((theme, rt) => ({
  header: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 11, paddingTop: rt.insets.top },
  glassWrap: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, overflow: 'hidden' },
  tabClip: { position: 'absolute', left: 0, right: 0, zIndex: 11, overflow: 'hidden' },
  tabTitleRow: { height: TAB_TITLE_H, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  tabBar: { height: TAB_BAR_H, justifyContent: 'center', paddingBottom: 12 },
  tabChips: { height: TAB_CHIPS_H, paddingBottom: 18 },
  hairline: { position: 'absolute', left: 0, right: 0, bottom: 0, height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.12)' },
  headerRow: { height: layout.headerBar, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg },
  headerTitle: { flex: 1, color: theme.colors.text, ...theme.typography.heading },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  large: { flex: 1, color: theme.colors.text, ...theme.typography.display },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.xxl, paddingBottom: theme.spacing.md },
  sectionFirst: { paddingTop: theme.spacing.sm },
  section: { flexShrink: 1, color: theme.colors.text, ...theme.typography.title },
  action: { color: theme.colors.textSecondary, ...theme.typography.body },
  cardTitle: { color: theme.colors.text, ...theme.typography.bodyLarge, marginTop: 10 },
  cardSub: { color: theme.colors.textSecondary, ...theme.typography.body, marginTop: 2 },
  center: { textAlign: 'center' },
  tint: { position: 'absolute', top: 0, left: 0, right: 0 },
}));
