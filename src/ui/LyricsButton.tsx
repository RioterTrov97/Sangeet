import { Pressable, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { Icon } from './Icon';
import type { LyricsButtonState } from './lyricsChoice';

const LABEL: Record<LyricsButtonState, string> = { on: 'Lyrics', ready: 'Lyrics', looking: 'Looking for lyrics', none: 'No lyrics for this song', failed: 'Retry lyrics' };
const CAPTION: Partial<Record<LyricsButtonState, string>> = { none: 'No lyrics', failed: 'Retry lyrics' };

/** The player's lyrics button. `caption`: say under the icon why there are none (needs room below it). */
export function LyricsButton({ state, size, color, accent, caption, style, onToggle, onRetry }: { state: LyricsButtonState; size: number; color: string; accent: string; caption?: boolean; style?: StyleProp<ViewStyle>; onToggle: () => void; onRetry: () => void }) {
  const off = state === 'none' || state === 'looking';
  const text = caption ? CAPTION[state] : undefined;
  return (
    <Pressable
      onPress={state === 'failed' ? onRetry : onToggle}
      disabled={off}
      hitSlop={style ? 0 : 12}
      style={style}
      accessibilityRole="button"
      accessibilityLabel={LABEL[state]}
      accessibilityState={{ selected: state === 'on', disabled: off }}>
      {/* Dimmed as one picture, so the line does not show through the bubble. */}
      <View style={off && styles.off} needsOffscreenAlphaCompositing={off}>
        <Icon name={state === 'failed' ? 'arrow.clockwise' : state === 'on' ? 'quote.bubble.fill' : 'quote.bubble'} size={size} weight="semibold" tintColor={state === 'on' ? accent : color} />
        {/* There is no SF Symbol (or Material one) of this bubble with a slash. */}
        {state === 'none' ? (
          <View style={styles.slashBox} pointerEvents="none">
            <View style={[styles.slash, { width: size * 1.25, backgroundColor: color }]} />
          </View>
        ) : null}
      </View>
      {text ? (
        <Text style={[styles.caption, { color }, off && styles.off]} numberOfLines={1} maxFontSizeMultiplier={1.1} accessible={false}>
          {text}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  off: { opacity: 0.4 },
  slashBox: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  slash: { height: 2.5, borderRadius: 1.25, transform: [{ rotate: '45deg' }] },
  caption: { position: 'absolute', bottom: 0, left: 0, right: 0, textAlign: 'center', fontFamily: theme.typography.heading.fontFamily, fontSize: 13, lineHeight: 16 },
}));
