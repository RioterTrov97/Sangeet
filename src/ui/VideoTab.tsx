import { Image } from 'expo-image';
import type { SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { useIsOffline } from '../downloads/net';
import { isLocalId } from '../local/id';
import { formatDuration } from '../player/format';
import { usePlayerStore } from '../player/store';
import { changeVideo, heldBack, openVideoTab, pickVideo, useVideoStore } from '../video/controller';
import { canChooseVideo, chosenVideo, hasOverride, isUserChoice, onlyTopResults, videoLookupFailed, type SlimCand } from '../video/counterpart';
import { TIER_LABEL, useSuggestions, videoThumb } from '../video/picker';
import { videoCaption, videoTabView } from '../video/tab';
import type { Track } from '../youtube/models';
import { Icon } from './Icon';
import { openVideoPicker } from './VideoPickerSheet';
import { VideoStage } from './VideoStage';
import { tap } from './haptic';

type Colors = { fg: { text: string; dim: string }; accent: string };
const SHOWN = 3;
/** The artwork's area is small: text grows with the phone's setting up to this, and then scrolls. */
const MAX_TEXT = 1.5;

/** The player's Video tab, in the artwork's place: the video, or what there is instead (looking, videos to choose from, none, offline). The song plays on meanwhile. */
export function VideoTab({ track, width, maxHeight, fg, accent }: { track: Track; width: number; maxHeight: number } & Colors) {
  const playing = useVideoStore((v) => (v.mode === 'video' || v.loading) && !v.picking);
  const busy = useVideoStore((v) => v.tabBusy);
  const note = useVideoStore((v) => v.tabNote);
  const videoId = useVideoStore((v) => v.videoId);
  const offline = useIsOffline();
  const list = useSuggestions(track.id);
  usePlayerStore((s) => s.duration); // the song's length, where the song itself does not carry it
  const view = videoTabView({ playing, local: isLocalId(track.id), offline, looking: busy, failed: videoLookupFailed(track.id), suggestions: canChooseVideo(track) ? list?.length : 0 });

  if (view === 'playing') {
    const mine = isUserChoice(track.id, videoId) ? chosenVideo(track.id) : undefined;
    return (
      <Scroll width={width} maxHeight={maxHeight}>
        <VideoStage width={width} />
        {mine ? (
          <View style={styles.under}>
            <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.caption, { color: fg.dim }]} numberOfLines={2}>
              {videoCaption(mine.label ?? TIER_LABEL[mine.tier], mine.ch)}
            </Text>
            <TextButton label="Change video" color={accent} onPress={() => void changeVideo(track)} />
          </View>
        ) : null}
      </Scroll>
    );
  }
  if (view === 'list') {
    const turnedOff = hasOverride(track.id) && !isUserChoice(track.id, chosenVideo(track.id)?.id);
    const held = heldBack(track);
    const { title, body } = turnedOff
      ? { title: 'You chose no video', body: 'Changed your mind? Tap one to play.' }
      : held
        ? { title: 'This video is a different length', body: `The song is ${formatDuration(held.songSec)}, the video ${formatDuration(held.videoSec)}. Tap to play it.` }
        : chosenVideo(track.id)
          ? { title: 'Choose a video', body: 'One of these might be right. Tap to play.' }
          : onlyTopResults(track.id)
            ? { title: 'Nothing matched closely', body: "These are YouTube's top results." }
            : { title: 'No music video found', body: list!.length > 1 ? 'One of these might be right. Tap to play.' : 'This one might be right. Tap to play.' };
    return (
      <Scroll width={width} maxHeight={maxHeight}>
        <View style={styles.head}>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.title, { color: fg.text }]} accessibilityRole="header">
            {title}
          </Text>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.body, { color: note ? fg.text : fg.dim }]} accessibilityLiveRegion="polite">
            {note ?? body}
          </Text>
        </View>
        {list!.slice(0, SHOWN).map((c) => (
          <Row key={c.id} c={c} fg={fg} onPress={() => void pickVideo(track, c.id)} />
        ))}
        <TextButton label="Show more videos" color={accent} onPress={() => openVideoPicker(track)} />
      </Scroll>
    );
  }
  const message = {
    looking: { title: 'Looking for a video', body: 'The song keeps playing while we look.' },
    offline: { title: "You're offline", body: 'Videos need a connection. Your song keeps playing.', icon: 'wifi.slash' as const },
    local: { title: 'No videos for this song', body: "This song is from your phone's own files.", icon: 'video' as const },
    none: { title: 'No videos for this song', body: note ?? "We couldn't find anything close on YouTube.", icon: 'video' as const, button: 'Check again' },
    failed: { title: "Couldn't check for videos", body: note ?? 'Your song keeps playing.', icon: 'video' as const, button: 'Try again' },
  }[view];
  return (
    <Scroll width={width} maxHeight={maxHeight}>
      <Message {...message} fg={fg} onPress={() => void openVideoTab(track, view === 'none')} />
    </Scroll>
  );
}

/** Large text or a small phone: what does not fit scrolls inside the artwork's area. */
function Scroll({ width, maxHeight, children }: { width: number; maxHeight: number; children: ReactNode }) {
  return (
    <ScrollView style={{ width, maxHeight, flexGrow: 0 }} alwaysBounceVertical={false} overScrollMode="never">
      {children}
    </ScrollView>
  );
}

function Message({ title, body, icon, button, fg, onPress }: { title: string; body: string; icon?: SFSymbol; button?: string; fg: Colors['fg']; onPress: () => void }) {
  return (
    <View style={styles.message}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${title}. ${body}`} style={styles.words}>
        {icon ? <Icon name={icon} size={40} tintColor={fg.dim} /> : <ActivityIndicator size="large" color={fg.text} />}
        <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.title, styles.centred, { color: fg.text }]}>{title}</Text>
        <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.body, styles.centred, { color: fg.dim }]}>{body}</Text>
      </View>
      {button ? (
        <Pressable onPress={() => (tap(), onPress())} style={({ pressed }) => [styles.pill, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={button}>
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.button, { color: fg.text }]}>{button}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Row({ c, fg, onPress }: { c: SlimCand; fg: Colors['fg']; onPress: () => void }) {
  const label = c.label ?? TIER_LABEL[c.tier];
  const length = c.dur ? formatDuration(c.dur) : undefined;
  return (
    <Pressable onPress={() => (tap(), onPress())} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={[`Play ${c.title}`, label, length, c.ch].filter(Boolean).join(', ')}>
      <Image source={{ uri: videoThumb(c.id) }} style={styles.thumb} contentFit="cover" />
      <View style={styles.text}>
        <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.rowTitle, { color: fg.text }]} numberOfLines={2}>
          {c.title}
        </Text>
        <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.meta, { color: fg.dim }]} numberOfLines={1}>
          {[label, length].filter(Boolean).join(' · ')}
        </Text>
        {c.ch ? (
          <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.meta, { color: fg.dim }]} numberOfLines={1}>
            {c.ch}
          </Text>
        ) : null}
      </View>
      <Icon name="play.fill" size={16} tintColor={fg.text} />
    </Pressable>
  );
}

function TextButton({ label, color, onPress }: { label: string; color: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => (tap(), onPress())} style={({ pressed }) => [styles.textButton, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={label}>
      <Text maxFontSizeMultiplier={MAX_TEXT} style={[styles.button, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create((theme) => ({
  head: { gap: 4, paddingBottom: 6 },
  title: { ...theme.typography.heading, fontSize: 20, lineHeight: 26 },
  body: { ...theme.typography.body, fontSize: 15, lineHeight: 20 },
  centred: { textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 7 },
  thumb: { width: 112, height: 63, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.08)' },
  text: { flex: 1, gap: 2 },
  rowTitle: { ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily, fontSize: 15, lineHeight: 19 },
  meta: { ...theme.typography.caption, fontSize: 13, lineHeight: 17 },
  message: { alignItems: 'center', gap: 16, paddingHorizontal: 20 },
  words: { alignItems: 'center', gap: 8 },
  pill: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 20, borderRadius: 22, backgroundColor: 'rgba(127,127,127,0.3)' },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  button: { ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily, fontSize: 15 },
  under: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 6 },
  caption: { flex: 1, ...theme.typography.caption, fontSize: 14, lineHeight: 19 },
  pressed: { opacity: 0.6 },
}));
