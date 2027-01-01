import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Share, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import TextTicker from 'react-native-text-ticker';
import { StyleSheet } from 'react-native-unistyles';
import type { SFSymbol } from 'expo-symbols';
import { Icon } from './Icon';

import { savedArtworkUrl, useIsAutoCached } from '../downloads/autoCache';
import { downloadTracks, removeDownload, retryDownload, useDownloadRow } from '../downloads/manager';
import { useIsOffline } from '../downloads/net';
import { useLyrics, useLyricsSync, useLyricsTiming } from '../lyrics/useLyrics';
import { toggleLike, useIsLiked } from '../library/store';
import { playOfflineSongs, seekTo, setRepeat, setShuffle, skipNext, skipPrevious, togglePlay, useLoading, useNowPlaying, usePlayerStore, useProgress } from '../player';
import { exitVideo, leaveVideoTab, openVideoTab, useCarPlayConnected, useVideoStore } from '../video/controller';
import { isLocalId } from '../local/id';
import { canChooseVideo, useVideoId } from '../video/counterpart';
import { Artwork } from './Artwork';
import { Backdrop } from './Backdrop';
import { IconButton } from './Controls';
import { Glass } from './Glass';
import { LyricsButton } from './LyricsButton';
import { LyricsView } from './LyricsView';
import { hasLyrics, useLyricsView } from './lyricsChoice';
import { PlainLyrics } from './PlainLyrics';
import { OutputButton } from '../remote/DeviceButton';
import { setTvQuality, setTvSide, useRemote, watchTvVideo } from '../remote/phone';
import { applyQuality } from '../video/quality';
import { AUDIO_LABEL, audioChoice, audioOptions, VIDEO_LABEL, videoOptions } from '../youtube/formats';
import { highQualitySeen } from '../youtube/resolver/quality';
import { useQuality } from '../youtube/resolver/qualitySettings';
import { sideOfLayout } from '../player/layout';
import { OnTvStrip } from './OnTvStrip';
import { Scrubber } from './Scrubber';
import { SwipeSkip } from './SwipeSkip';
import { VideoTab } from './VideoTab';
import { tap } from './haptic';
import { ActionSheetHost } from './ActionSheet';
import { addToPlaylistPage } from './actions';
import { go, openAlbum, openArtist } from './nav';
import { dropFailedOpening, useOpening } from './opening';
import { setPlayerOpen } from './playerOpen';
import { openActionSheet, type SheetAction } from './sheet';
import { openVideoPicker } from './VideoPickerSheet';
import { foregroundFor } from './palette/derive';
import { usePalette } from './palette/store';
import { SheetScreen } from './Screen';
import { pillItems, type PillItem } from './modePill';

export function PlayerScreen() {
  // The player is a native modal, so the sheet needs its own provider (the root one renders behind it).
  return (
    <BottomSheetModalProvider>
      <PlayerContent />
    </BottomSheetModalProvider>
  );
}

type View3 = 'song' | 'video' | 'lyrics';

/** Song | Video pill (lyrics live in the bottom row). A lone segment (CarPlay, a TV without a video) is selected and non-interactive. */
function ModePill({ value, items, onChange }: { value: View3; items: PillItem[]; onChange: (v: View3) => void }) {
  const palette = usePalette();
  const songOnly = items.length === 1;
  return (
    <Glass radius={20} style={pillStyles.wrap} tint="rgba(0,0,0,0.28)" intensity={30}>
      <View style={pillStyles.row} accessibilityRole="tablist">
        {items.map((it) => {
          const on = songOnly || value === it.key;
          return (
            <Pressable key={it.key} disabled={songOnly} onPress={() => onChange(it.key)} style={[pillStyles.seg, on && { backgroundColor: palette.accent }]} accessibilityRole="tab" accessibilityState={{ selected: on, disabled: songOnly }} accessibilityLabel={it.a11y ?? it.label}>
              <Text style={[pillStyles.text, on && { color: palette.onAccent }]}>{it.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </Glass>
  );
}

const pillStyles = StyleSheet.create((theme) => ({
  wrap: { alignSelf: 'center' },
  row: { flexDirection: 'row', padding: 3 },
  seg: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 17 },
  text: { color: '#fff', ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
}));

function GlassCircleFace({ name, color = '#fff', size = 40 }: { name: SFSymbol; color?: string; size?: number }) {
  return (
    <Glass radius={size / 2} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }} interactive>
      <Icon name={name} size={size * 0.45} tintColor={color} />
    </Glass>
  );
}

function GlassCircle({ name, label, onPress, color = '#fff', size = 40 }: { name: SFSymbol; label: string; onPress: () => void; color?: string; size?: number }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
      <GlassCircleFace name={name} color={color} size={size} />
    </Pressable>
  );
}

/** One of the four plain icons under the playback controls; while on, it takes the song's colour. */
function BottomButton({ name, active, color, label, onPress }: { name: SFSymbol; active: boolean; color: string; label: string; onPress: () => void }) {
  const { accent } = usePalette();
  return (
    <Pressable onPress={onPress} style={styles.bottomItem} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: active }}>
      <Icon name={name} size={25} weight="semibold" tintColor={active ? accent : color} />
    </Pressable>
  );
}

/** The artwork sits back a little while its song loads and comes forward when it plays. */
function Settle({ waiting, children }: { waiting: boolean; children: ReactNode }) {
  const p = useSharedValue(waiting ? 0 : 1);
  useEffect(() => {
    p.set(withTiming(waiting ? 0 : 1, { duration: 320, easing: Easing.out(Easing.cubic) }));
  }, [waiting, p]);
  const s = useAnimatedStyle(() => ({ transform: [{ scale: 0.92 + 0.08 * p.get() }], opacity: 0.75 + 0.25 * p.get() }));
  return <Animated.View style={s}>{children}</Animated.View>;
}

function PlayerContent() {
  const now = useNowPlaying();
  const { isPlaying, shuffle, repeat } = now;
  // Just tapped and not in the queue yet: shown at once, with a spinner. The controls wait, as they would act on the song before it.
  const opening = useOpening((o) => o.item);
  const track = opening ? opening.track : now.track;
  const starting = usePlayerStore((s) => s.starting);
  const loading = useLoading() || (!!opening && !opening.failed);
  const progress = useProgress();
  const position = opening ? 0 : progress.position;
  const duration = opening ? (opening.track?.durationSec ?? 0) : progress.duration;
  const palette = usePalette();
  const fg = foregroundFor(palette.bg);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const liked = useIsLiked(track?.id);
  const dl = useDownloadRow(track?.id);
  const offline = useIsOffline();
  const autoSaved = useIsAutoCached(track?.id);
  // Offline on a song that needs the network: a quiet line under the artist (the song still waits; nothing is blocked).
  const offlineHint = offline && dl?.state !== 'done' && !autoSaved;
  // The on-device artwork (checked once per song / save state, not on every progress tick): offline the remote art is not loadable.
  const dlDone = dl?.state === 'done';
  const savedArt = useMemo(() => (track && (autoSaved || dlDone) ? savedArtworkUrl(track.id) : undefined), [track, autoSaved, dlDone]);
  const videoId = useVideoId(track);
  const carPlay = useCarPlayConnected();
  // The Video tab opens at the tap: while the video loads the stage shows the artwork and a spinner (loading is only set by an enter or in video mode); `tabFor` is its looking, suggestions and no-video screens.
  const mode = useVideoStore((v) => (!opening && (v.mode === 'video' || v.loading || (!!v.tabFor && v.tabFor === track?.id)) ? 'video' : 'song'));
  const quality = useQuality();
  const tvName = useRemote((r) => (r.status === 'off' ? undefined : r.tvName));
  const tvSide = useRemote((r) => (r.tvLayout ? sideOfLayout(r.tvLayout) : r.tvMode));
  const tvVideoId = useRemote((r) => r.tvInfo?.videoId);
  const videoNote = useVideoStore((v) => v.error);
  const [stage, setStage] = useState({ w: width, h: 320 });
  const { lyrics, status, retry: retryLyrics } = useLyrics(track);
  const lyricsView = useLyricsView(track ? status : 'loading', hasLyrics(lyrics));
  const timing = useLyricsTiming(track);
  const sync = useLyricsSync(track);
  const offset = timing.offsetMs;

  useEffect(() => {
    setPlayerOpen(true);
    return () => {
      setPlayerOpen(false);
      leaveVideoTab();
      dropFailedOpening();
    };
  }, []);
  useEffect(() => {
    useVideoStore.setState({ error: undefined });
  }, [track?.id]);

  if (!track && !opening) {
    return (
      <SheetScreen style={[styles.container, styles.center]}>
        <Backdrop blobs={false} />
        <Text style={[styles.sub, { color: fg.dim }]}>Nothing playing</Text>
      </SheetScreen>
    );
  }
  const title = opening?.title ?? track!.title;
  const artist = opening ? (opening.failed ? "Couldn't load it. Tap to try again." : (opening.subtitle ?? '')) : track!.artists.map((a) => a.name).join(', ');
  const art = opening?.art ?? track!.artwork;
  const artSize = Math.max(120, Math.min(width - 48, stage.h - 8, 380));
  const remote = !!tvName;
  // Controlling a TV: the artwork stays on the phone (no local video); the Audio / Video switch drives the TV's layout.
  const view: View3 = lyricsView.shown ? 'lyrics' : remote ? 'song' : mode;
  const pillValue: View3 = lyricsView.shown ? 'lyrics' : remote ? (tvSide === 'video' ? 'video' : 'song') : mode;
  const pick = (v: View3) => {
    if (!track) return;
    tap();
    const showing = useVideoStore.getState();
    const videoOn = showing.mode === 'video' || showing.loading;
    if (v === 'lyrics') {
      if (!videoOn) leaveVideoTab(); // no video turns up behind the lyrics
      return lyricsView.show(true);
    }
    lyricsView.show(false);
    if (remote) return setTvSide(v === 'video' ? 'video' : 'audio');
    if (v === 'video' && mode !== 'video') void openVideoTab(track);
    if (v === 'song' && mode === 'video') {
      leaveVideoTab();
      useVideoStore.setState({ error: undefined });
      void exitVideo();
    }
  };
  const qualityPick = (kind: 'video' | 'audio', v: string) => () => void (remote ? setTvQuality(kind, v) : applyQuality(kind, v));
  const openMenu = () => {
    if (!track) return;
    const link = `https://music.youtube.com/watch?v=${track.id}`;
    const local = isLocalId(track.id); // a song from this iPhone: no download, share link or video
    const download: SheetAction[] =
      dl?.state === 'done'
        ? [{ id: 'undl', label: 'Remove download', icon: 'trash', onPress: () => removeDownload(track.id) }]
        : dl?.state === 'failed'
          ? [{ id: 'retrydl', label: 'Retry download', icon: 'arrow.clockwise', onPress: () => retryDownload(track.id) }]
          : [{ id: 'dl', label: dl ? 'Downloading…' : 'Download', icon: 'arrow.down.circle', onPress: () => void (!dl && downloadTracks([track])) }];
    const audio = audioOptions(highQualitySeen());
    openActionSheet({
      header: { title: track.title, subtitle: artist, art: track.artwork },
      actions: [
        ...(view === 'lyrics' && hasLyrics(lyrics) ? [{ id: 'fulllyrics', label: 'Full-screen lyrics', icon: 'arrow.up.left.and.arrow.down.right' as const, onPress: () => go('/lyrics') }] : []),
        ...(local ? [] : download),
        ...(local ? [] : [{ id: 'share', label: 'Share', icon: 'square.and.arrow.up' as const, onPress: () => void Share.share({ message: link }) }]),
        ...(local ? [] : [{ id: 'vq', label: 'Video quality', icon: 'play.rectangle' as const, sub: { title: 'Video quality', actions: videoOptions('ios', undefined).map((v) => ({ id: `vq:${v}`, label: VIDEO_LABEL[v], icon: 'play.rectangle' as const, checked: quality.video === v, onPress: qualityPick('video', v) })) } }]),
        ...(local ? [] : [{ id: 'aq', label: 'Audio quality', icon: 'waveform' as const, sub: { title: 'Audio quality', actions: audio.map((a) => ({ id: `aq:${a}`, label: AUDIO_LABEL[a], icon: 'waveform' as const, checked: audioChoice(quality.audio, audio) === a, onPress: qualityPick('audio', a) })) } }]),
        ...(videoId && !remote && mode !== 'video' && !carPlay ? [{ id: 'wv', label: 'Watch video', icon: 'play.rectangle.fill' as const, onPress: () => void openVideoTab(track) }] : []),
        ...(remote && tvVideoId !== null && tvSide !== 'video' ? [{ id: 'wvtv', label: 'Watch video on TV', icon: 'play.rectangle.fill' as const, onPress: () => watchTvVideo() }] : []),
        ...(canChooseVideo(track) ? [{ id: 'cv', label: 'Choose video', icon: 'play.rectangle.on.rectangle' as const, onPress: () => openVideoPicker(track) }] : []),
        { id: 'addpl', label: 'Add to playlist', icon: 'music.note.list', sub: addToPlaylistPage(async () => [track], track.title) },
        ...(track.album?.id ? [{ id: 'album', label: 'Go to album', icon: 'square.stack' as const, onPress: () => (router.back(), openAlbum(track.album!.id)) }] : []),
        ...(track.artists[0]?.id ? [{ id: 'artist', label: 'Go to artist', icon: 'person.circle' as const, onPress: () => (router.back(), openArtist(track.artists[0].id!)) }] : []),
      ],
    });
  };

  return (
    <SheetScreen style={[styles.container, { paddingBottom: insets.bottom + 20 }]}>
      <Backdrop paused={view === 'lyrics'} flat={view === 'lyrics'} />
      <View style={styles.top}>
        <IconButton name="chevron.down" color={fg.text} label="Close player" onPress={() => router.back()} />
        <ModePill value={pillValue} items={pillItems({ carPlay, remote, tvHasVideo: tvVideoId === undefined ? undefined : !!tvVideoId })} onChange={pick} />
        <IconButton name="list.bullet" size={24} color={fg.text} label="Queue, up next" onPress={() => go('/queue' as never)} />
      </View>

      <View style={styles.stage} onLayout={(e) => setStage({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
        {view === 'lyrics' ? (
          lyrics?.synced?.length ? (
            <LyricsView lines={lyrics.synced} offsetMs={offset} compact sync={sync} />
          ) : (
            lyrics?.plain ? (
              <PlainLyrics text={lyrics.plain} trackId={track!.id} />
            ) : (
              <Text style={styles.msg}>Looking for lyrics...</Text>
            )
          )
        ) : (
          <SwipeSkip style={styles.artWrap} scrolls={view === 'video'}>
            {view === 'video' && track ? <VideoTab track={track} width={Math.min(width - 48, 520)} maxHeight={stage.h} fg={fg} accent={palette.accent} /> : <Settle waiting={!!opening || starting}><Artwork art={art} size={artSize} style={styles.art} saved={savedArt} preferSaved={offline} /></Settle>}
          </SwipeSkip>
        )}
      </View>
      {videoNote && view === 'song' && !remote ? <Text style={styles.note}>{videoNote}</Text> : null}
      {remote ? <OnTvStrip color={fg.text} dim={fg.dim} accent={palette.accent} /> : null}

      <View style={styles.metaRow}>
        <View style={styles.meta}>
          <TextTicker style={[styles.title, { color: fg.text }]} duration={9000} loop bounce={false} repeatSpacer={50} marqueeDelay={1500} accessibilityRole="header">
            {title}
          </TextTicker>
          <Pressable disabled={!track} onPress={() => (track?.artists[0]?.id ? (router.back(), openArtist(track.artists[0].id)) : undefined)} accessibilityRole="button" accessibilityLabel={`Artist ${artist}`}>
            <Text style={[styles.sub, { color: fg.dim }]} numberOfLines={1}>
              {artist}
            </Text>
          </Pressable>
          {offlineHint && !opening && !tvName ? (
            <Pressable onPress={() => { tap(); void playOfflineSongs(); }} style={styles.offline} accessibilityRole="button" accessibilityLabel="You're offline. This song plays when you're back online. Play offline songs">
              <Icon name="wifi.slash" size={13} tintColor={fg.dim} />
              <Text style={[styles.offlineText, { color: fg.dim }]} numberOfLines={1}>
                Offline · <Text style={{ color: palette.accent }}>Play offline songs</Text>
              </Text>
            </Pressable>
          ) : null}
          {tvName ? (
            <Text style={[styles.sub, { color: palette.accent }]} numberOfLines={1} accessibilityLabel={`Playing on ${tvName}`}>
              Playing on {tvName}
            </Text>
          ) : null}
        </View>
        <View style={[styles.side, !track && styles.off]} pointerEvents={track ? 'auto' : 'none'}>
          <GlassCircle name={liked ? 'heart.fill' : 'heart'} color={liked ? palette.accent : fg.text} label={liked ? 'Remove from Liked Songs' : 'Add to Liked Songs'} onPress={() => { if (!track) return; tap(); toggleLike(track); }} />
          <Pressable onPress={openMenu} accessibilityRole="button" accessibilityLabel="More options">
            <GlassCircleFace name="ellipsis" color={fg.text} />
          </Pressable>
        </View>
      </View>

      <View style={styles.seek}>
        <Scrubber position={position} duration={duration} onSeek={(s) => void (!opening && seekTo(s))} tint={palette.accent} dim={fg.dim} />
      </View>

      <View style={styles.controls}>
        <IconButton name="backward.fill" size={38} color={fg.text} label="Previous" onPress={() => { if (opening) return; tap(); void skipPrevious(); }} />
        <Pressable onPress={() => { tap(); if (!opening) void togglePlay(); else if (opening.failed) opening.retry(); }} accessibilityRole="button" accessibilityLabel={opening?.failed ? 'Try again' : opening ? 'Loading' : loading ? 'Loading, pause' : isPlaying ? 'Pause' : 'Play'} style={[styles.play, { backgroundColor: palette.accent }]}>
          {loading ? <ActivityIndicator size="large" color={palette.onAccent} /> : <Icon name={opening ? 'arrow.clockwise' : isPlaying ? 'pause.fill' : 'play.fill'} size={34} tintColor={palette.onAccent} />}
        </Pressable>
        <IconButton name="forward.fill" size={38} color={fg.text} label="Next" onPress={() => { if (opening) return; tap(); void skipNext(); }} />
      </View>

      <View style={styles.bottom}>
        <LyricsButton state={lyricsView.button} size={25} color={fg.text} accent={palette.accent} caption style={styles.bottomItem} onToggle={() => pick(view === 'lyrics' ? 'song' : 'lyrics')} onRetry={() => (tap(), retryLyrics())} />
        <BottomButton name="shuffle" active={shuffle} color={fg.text} label={shuffle ? 'Shuffle on' : 'Shuffle off'} onPress={() => { if (opening) return; tap(); void setShuffle(!shuffle); }} />
        <BottomButton name={repeat === 'one' ? 'repeat.1' : 'repeat'} active={repeat !== 'off'} color={fg.text} label={`Repeat ${repeat}`} onPress={() => { if (opening) return; tap(); void setRepeat(repeat === 'off' ? 'all' : repeat === 'all' ? 'one' : 'off'); }} />
        <OutputButton size={29} bold tint={fg.text} activeTint={palette.accent} style={styles.bottomItem} />
      </View>
      <ActionSheetHost scope="player" />
    </SheetScreen>
  );
}

const styles = StyleSheet.create((theme) => ({
  container: {},
  center: { alignItems: 'center', justifyContent: 'center' },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: theme.spacing.xl, paddingTop: 12, paddingBottom: theme.spacing.sm },
  stage: { flex: 1, justifyContent: 'center', marginVertical: 12 },
  artWrap: { alignItems: 'center', justifyContent: 'center' },
  art: { borderRadius: 10 },
  msg: { color: 'rgba(255,255,255,0.8)', ...theme.typography.bodyLarge, textAlign: 'center', paddingHorizontal: theme.spacing.xl },
  note: { color: 'rgba(255,255,255,0.75)', ...theme.typography.caption, textAlign: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.xl, marginTop: theme.spacing.lg },
  meta: { flex: 1, gap: 2 },
  side: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  off: { opacity: 0.4 },
  title: { color: '#fff', ...theme.typography.display, fontSize: 24, lineHeight: 30 },
  sub: { ...theme.typography.bodyLarge },
  offline: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, alignSelf: 'flex-start' },
  offlineText: { ...theme.typography.caption },
  seek: { paddingHorizontal: theme.spacing.xl, marginTop: theme.spacing.sm },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: theme.spacing.xl, marginTop: theme.spacing.md },
  play: { width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center' },
  bottom: { flexDirection: 'row', paddingHorizontal: theme.spacing.md, marginTop: theme.spacing.lg },
  /** The room below the icon is for the lyrics button's caption. */
  bottomItem: { flex: 1, height: 54, paddingBottom: 18, alignItems: 'center', justifyContent: 'center' },
}));
