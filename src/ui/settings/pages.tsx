import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { setReportHistory, signOut, syncYtLibrary, useAuth } from '../../auth/store';
import { clearAutoCache, useAutoCache } from '../../downloads/autoCache';
import { fmtBytes } from '../../downloads/format';
import { gbToBytes, LIMIT_OPTIONS_GB } from '../../downloads/lru';
import { removeAllDownloads, usedBytes, useDownloads } from '../../downloads/manager';
import { setForcedOffline, useNet } from '../../downloads/net';
import { AHEAD_MAX, AHEAD_MIN, AUTO_CACHE_OPTIONS_MB, setDownloadSettings, useDownloadSettings } from '../../downloads/settings';
import { DEVICE } from '../../local/wording';
import { PROVIDERS } from '../../lyrics';
import { moveSource, THIRD_PARTY_SOURCES, toggleSource, useLyricsSources } from '../../lyrics/settings';
import { clearListening } from '../../mixes';
import { MIX_SIZES, setMixSettings, useMixSettings } from '../../mixes/settings';
import { usePlayerStore } from '../../player/store';
import { setAllowLyric, useVideoSettings } from '../../video/settings';
import { LANGUAGE_OPTIONS, REGION_OPTIONS, setContentLocale, useContentLocale } from '../../youtube/contentLocale';
import { AUDIO_LABEL, audioChoice, audioOptions, VIDEO_LABEL, VIDEO_QUALITIES, type AudioQuality, type VideoQuality } from '../../youtube/formats';
import { highQualitySeen } from '../../youtube/resolver/quality';
import { setQuality, useQuality } from '../../youtube/resolver/qualitySettings';
import { useStreamInfo } from '../../youtube/resolver/streamInfo';
import { APP_ICONS, chooseIcon, currentIcon, iconsSupported } from '../appIcon';
import { AccountAvatar } from '../AvatarMenu';
import { BackupServerSection } from '../BackupServerSection';
import { IconButton } from '../Controls';
import { SectionTitle } from '../Layout';
import { setMatchColors, usePaletteStore } from '../palette/store';
import { confirmSheet } from '../sheet';
import { UpdatesSection } from '../UpdatesSection';
import { ActionRow, ChoiceRow, Group, Note, SettingsPage, StepperRow, SwitchRow, type Option } from './parts';
import { SETTINGS_PAGES, storageBar, type SettingsPageId } from './summary';
import { go } from '../nav';

function AccountPage() {
  const { status, reportHistory, syncing, account } = useAuth();
  if (status !== 'signedIn')
    return (
      <View style={styles.block}>
        <Text style={styles.body}>
          {status === 'expired' ? 'Your session expired. Sign in again to restore your personalised Home and library. Everything else keeps working.' : 'Optional. Sign in with Google for a personalised Home, your YouTube Music library and synced likes. Playback never needs an account.'}
        </Text>
        <Pressable style={styles.primary} onPress={() => go('/signin')} accessibilityRole="button" accessibilityLabel="Sign in with Google">
          <Text style={styles.primaryText}>Sign in with Google</Text>
        </Pressable>
      </View>
    );
  return (
    <>
      <View style={styles.who}>
        <AccountAvatar size={56} />
        <View style={styles.flex}>
          <Text style={styles.name}>{account?.name ?? 'YouTube Music'}</Text>
          <Text style={styles.body}>{account?.handle ?? 'Signed in to YouTube Music'}</Text>
        </View>
      </View>
      <Group note={`YouTube Music uses them to tune your Quick picks and mixes. Turn off to keep them on this ${DEVICE} only.`}>
        <SwitchRow label="Add played songs to YouTube history" value={reportHistory} onChange={setReportHistory} />
      </Group>
      <Group title="Library" note="Your playlists, liked songs and artists appear in Library, and likes sync to your account.">
        <ActionRow label={syncing ? 'Syncing…' : 'Sync library now'} onPress={() => void syncYtLibrary()} />
        <ActionRow
          label="Sign out"
          danger
          onPress={() => confirmSheet({ title: 'Sign out?', text: 'This removes the YouTube Music rows from your library and returns to anonymous mode. Local likes, playlists and downloads stay.', label: 'Sign out', icon: 'rectangle.portrait.and.arrow.right', onConfirm: () => void signOut() })}
        />
      </Group>
    </>
  );
}

const SAME = { value: 'same', label: 'Same as Wi-Fi' } as const;
const VIDEO_OPTIONS: Option<VideoQuality>[] = VIDEO_QUALITIES.map((value) => ({ value, label: VIDEO_LABEL[value] }));

function QualityPage() {
  const q = useQuality();
  const nowId = usePlayerStore((s) => s.queue[s.index]?.id);
  const now = useStreamInfo((s) => (nowId ? s.byId[nowId] : undefined));
  const lyricVideos = useVideoSettings((v) => v.allowLyric);
  const audio = audioOptions(highQualitySeen());
  const audioRows: Option<AudioQuality>[] = audio.map((value) => ({ value, label: AUDIO_LABEL[value] }));
  return (
    <>
      <Group title="On Wi-Fi" first note={now ? `Now playing: ${now}.` : undefined}>
        <ChoiceRow<AudioQuality> label="Audio" sheetTitle="Audio quality" sheetSub="On Wi-Fi" options={audioRows} value={audioChoice(q.audio, audio)} onPick={(v) => setQuality({ audio: v })} />
        <ChoiceRow<VideoQuality> label="Video" sheetTitle="Video quality" sheetSub="On Wi-Fi" options={VIDEO_OPTIONS} value={q.video} onPick={(v) => setQuality({ video: v })} />
      </Group>
      <Group title="On mobile data" note="Best is the best AAC YouTube offers, usually 128 kbps (256 kbps with Premium). Data saver is about 48 kbps. Maximum video plays up to 1080p. Changes apply from the next song or video.">
        <ChoiceRow<AudioQuality | 'same'> label="Audio" sheetTitle="Audio quality" sheetSub="On mobile data" options={[SAME, ...audioRows]} value={q.audioMobile === 'same' ? 'same' : audioChoice(q.audioMobile, audio)} onPick={(v) => setQuality({ audioMobile: v })} />
        <ChoiceRow<VideoQuality | 'same'> label="Video" sheetTitle="Video quality" sheetSub="On mobile data" options={[SAME, ...VIDEO_OPTIONS]} value={q.videoMobile} onPick={(v) => setQuality({ videoMobile: v })} />
      </Group>
      <Group title="Music videos" note="Only a lyric video of the same song by the same artist is used. Change the video of one song from the player menu, Choose video.">
        <SwitchRow label="Use lyric videos when there is no music video" value={lyricVideos} onChange={setAllowLyric} />
      </Group>
    </>
  );
}

const LIMITS: Option<number>[] = LIMIT_OPTIONS_GB.map((gb) => ({ value: gb, label: gb ? `${gb} GB` : 'No limit' }));
const AUTO_SPACE: Option<number>[] = AUTO_CACHE_OPTIONS_MB.map((mb) => ({ value: mb, label: mb ? (mb >= 1024 ? `${mb / 1024} GB` : `${mb} MB`) : 'Off' }));

function StorageBar() {
  const used = useDownloads((s) => (s.rev, usedBytes()));
  const auto = useAutoCache((s) => s.bytes);
  const { limitGb, autoCacheMb } = useDownloadSettings();
  const bar = storageBar({ downloads: used, auto }, { downloads: limitGb ? gbToBytes(limitGb) : 0, auto: autoCacheMb * 1024 ** 2 });
  return (
    <View style={styles.storage} accessible accessibilityLabel={`${fmtBytes(used + auto)} used on this ${DEVICE}. Downloads ${fmtBytes(used)}, saved as you play ${fmtBytes(auto)}`}>
      <View style={styles.storageTop}>
        <Text style={styles.storageTotal}>{fmtBytes(used + auto)}</Text>
        <Text style={styles.body}>used on this {DEVICE}</Text>
      </View>
      <View style={styles.bar}>
        <View style={[styles.barDownloads, { width: `${bar.downloads * 100}%` }]} />
        <View style={[styles.barAuto, { width: `${bar.auto * 100}%` }]} />
      </View>
      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.barDownloads]} />
          <Text style={styles.body}>Downloads {fmtBytes(used)}</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, styles.barAuto]} />
          <Text style={styles.body}>Saved as you play {fmtBytes(auto)}</Text>
        </View>
      </View>
    </View>
  );
}

function DownloadsPage() {
  const st = useDownloadSettings();
  const forced = useNet((s) => s.forcedOffline);
  const autoUsed = useAutoCache((s) => s.bytes);
  return (
    <>
      <StorageBar />
      <Group title="Your downloads" note={`Downloads use your Wi-Fi audio quality${Platform.OS === 'ios' ? ' (AAC on iPhone)' : ''}. Over the limit, auto-downloaded songs are removed least recently played first. Songs you download yourself are kept.`}>
        <SwitchRow label="Download on Wi-Fi only" value={st.wifiOnly} onChange={(v) => setDownloadSettings({ wifiOnly: v })} />
        <SwitchRow label="Auto-download Liked Songs" value={st.autoDownloadLiked} onChange={(v) => setDownloadSettings({ autoDownloadLiked: v })} />
        <ChoiceRow label="Storage limit" sheetSub="For your downloads" options={LIMITS} value={st.limitGb} onPick={(v) => setDownloadSettings({ limitGb: v })} />
      </Group>
      <Group title="Saved as you play" note="Songs you play are saved whole so they replay instantly and work offline. When full, songs you played once are removed first, then the least played; liked and often played songs stay longest.">
        <ChoiceRow label="Space to use" sheetSub="For songs saved as you play" options={AUTO_SPACE} value={st.autoCacheMb} onPick={(v) => setDownloadSettings({ autoCacheMb: v })} />
        {st.autoCacheMb > 0 ? (
          <>
            <StepperRow label="Songs to save ahead" value={st.autoAhead} min={AHEAD_MIN} max={AHEAD_MAX} onChange={(n) => setDownloadSettings({ autoAhead: n })} />
            <SwitchRow label="Save ahead on mobile data" sub={st.aheadOnMobile ? undefined : 'Off: only the next song is saved'} value={st.aheadOnMobile} onChange={(v) => setDownloadSettings({ aheadOnMobile: v })} />
          </>
        ) : null}
      </Group>
      <Group title="Free up space">
        {autoUsed > 0 ? (
          <ActionRow
            label="Clear songs saved as you play"
            danger
            onPress={() => confirmSheet({ title: 'Clear songs saved as you play?', text: 'They are removed from this device and stream again next time. Songs you downloaded yourself are kept.', label: 'Clear', onConfirm: clearAutoCache })}
          />
        ) : null}
        <ActionRow label="Remove all downloads" danger onPress={() => confirmSheet({ title: 'Remove all downloads?', text: 'Downloaded songs are deleted from this device.', label: 'Remove all', onConfirm: removeAllDownloads })} />
      </Group>
      {__DEV__ ? (
        <Group title="Developer">
          <SwitchRow label="Force offline" value={forced} onChange={setForcedOffline} />
        </Group>
      ) : null}
    </>
  );
}

function LyricsPage() {
  const sources = useLyricsSources((s) => s.sources);
  return (
    <>
      <Note>Tried from top to bottom until one has lyrics.</Note>
      {sources.map((src, i) => {
        const { label } = PROVIDERS[src.id];
        return (
          <SwitchRow key={src.id} label={label} sub={THIRD_PARTY_SOURCES.has(src.id) ? 'Third-party, may be unavailable' : undefined} value={src.enabled} onChange={() => toggleSource(src.id)}>
            <IconButton name="chevron.up" size={18} label={`Move ${label} up`} onPress={() => i > 0 && moveSource(src.id, -1)} style={[styles.move, i === 0 && styles.dim]} />
            <IconButton name="chevron.down" size={18} label={`Move ${label} down`} onPress={() => i < sources.length - 1 && moveSource(src.id, 1)} style={[styles.move, i === sources.length - 1 && styles.dim]} />
          </SwitchRow>
        );
      })}
    </>
  );
}

const SIZES: Option<number>[] = MIX_SIZES.map((n) => ({ value: n, label: String(n) }));

function MixesPage() {
  const { learn, size } = useMixSettings();
  return (
    <>
      <Group note={`Counts the songs you play, to make lists like Most played and Forgotten favourites. Kept on this ${DEVICE} only, for up to 12 months.`}>
        <SwitchRow label="Learn from what I play" value={learn} onChange={(v) => setMixSettings({ learn: v })} />
      </Group>
      <Group title="Lists" note="Clearing keeps your History, likes and playlists as they are.">
        <ChoiceRow label="Songs in each list" sheetSub="Your Mixes" options={SIZES} value={size} onPick={(v) => setMixSettings({ size: v })} />
        <ActionRow
          label="Clear listening data"
          danger
          onPress={() => confirmSheet({ title: 'Clear listening data?', text: 'Play counts are deleted and Your Mixes start again. Your History, likes and playlists stay as they are.', label: 'Clear', onConfirm: clearListening })}
        />
      </Group>
    </>
  );
}

function AppIcons() {
  const [sel, setSel] = useState(currentIcon());
  return (
    <>
      <SectionTitle title="App icon" />
      <View style={styles.icons}>
        {APP_ICONS.map((ic) => (
          <Pressable key={ic.id} onPress={() => void chooseIcon(ic.id).then(() => setSel(ic.id)).catch(() => {})} accessibilityRole="button" accessibilityState={{ selected: sel === ic.id }} accessibilityLabel={`App icon ${ic.label}`} style={styles.iconCell}>
            <Image source={ic.preview} style={[styles.iconImg, sel === ic.id && styles.iconSel]} />
            <Text style={styles.iconLabel} numberOfLines={2}>{ic.label}</Text>
          </Pressable>
        ))}
      </View>
      <Note>iOS shows its own confirmation when the icon changes.</Note>
    </>
  );
}

function AppearancePage() {
  const match = usePaletteStore((s) => s.matchColors);
  return (
    <>
      <Group note="Tints the player, lyrics and mini-player with the artwork colours. Off keeps the static green theme.">
        <SwitchRow label="Match colours to music" value={match} onChange={setMatchColors} />
      </Group>
      {iconsSupported() ? <AppIcons /> : null}
    </>
  );
}

function LanguagePage() {
  const { lang, region } = useContentLocale();
  return (
    <Group note="What YouTube Music shows on Home, charts and search. Changing it reloads Home.">
      <ChoiceRow label="Language" sheetSub="What YouTube Music shows you" options={LANGUAGE_OPTIONS} value={lang} onPick={(v) => setContentLocale({ lang: v })} />
      <ChoiceRow label="Region" sheetSub="Charts and new music" options={REGION_OPTIONS} value={region} onPick={(v) => setContentLocale({ region: v })} />
    </Group>
  );
}

const LICENSES = ['Expo and React Native (MIT)', 'react-native-nitro-player (MIT)', 'youtubei.js (MIT)', 'TanStack Query (MIT)', 'Unistyles (MIT)', 'Reanimated and Gesture Handler (MIT)', 'FlashList (MIT)', 'Figtree typeface (SIL OFL 1.1)', 'Lyrics: LRCLIB (lrclib.net) and YouTube Music'];

function AboutPage() {
  return (
    <>
      <Note>{`Sangeet ${Constants.expoConfig?.version ?? '0.1.0'}. A personal, open-source music player. Not affiliated with any streaming service.`}</Note>
      <SectionTitle title="Licenses" />
      {LICENSES.map((l) => (
        <Note key={l}>{l}</Note>
      ))}
    </>
  );
}

const PAGES: Record<SettingsPageId, () => React.JSX.Element> = {
  account: AccountPage,
  quality: QualityPage,
  downloads: DownloadsPage,
  lyrics: LyricsPage,
  mixes: MixesPage,
  appearance: AppearancePage,
  language: LanguagePage,
  server: BackupServerSection,
  updates: UpdatesSection,
  about: AboutPage,
};

/** One page of Settings (`/settings/<id>`). */
export function SettingsPageScreen({ page }: { page: SettingsPageId }) {
  const Page = PAGES[page];
  return (
    <SettingsPage title={SETTINGS_PAGES[page]}>
      <Page />
    </SettingsPage>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  body: { color: theme.colors.textSecondary, ...theme.typography.body },
  block: { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, gap: theme.spacing.lg, alignItems: 'flex-start' },
  primary: { paddingHorizontal: theme.spacing.xl, paddingVertical: theme.spacing.md, borderRadius: theme.radii.full, backgroundColor: theme.colors.accent },
  primaryText: { color: '#000', ...theme.typography.heading },
  who: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  name: { color: theme.colors.text, ...theme.typography.heading },
  storage: { paddingHorizontal: theme.spacing.lg, paddingTop: theme.spacing.sm, gap: theme.spacing.md },
  storageTop: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  storageTotal: { color: theme.colors.text, ...theme.typography.title },
  bar: { flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', backgroundColor: theme.colors.surfaceElevated },
  barDownloads: { backgroundColor: theme.colors.accent },
  barAuto: { backgroundColor: theme.colors.textSecondary },
  legend: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 20, rowGap: theme.spacing.xs },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm },
  dot: { width: 8, height: 8, borderRadius: 4 },
  move: { padding: theme.spacing.xs },
  dim: { opacity: 0.3 },
  icons: { flexDirection: 'row', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingBottom: theme.spacing.sm },
  iconCell: { flex: 1, alignItems: 'center', gap: 6 },
  iconImg: { width: 64, height: 64, borderRadius: 15, borderWidth: 2, borderColor: 'transparent' },
  iconSel: { borderColor: '#fff' },
  iconLabel: { color: theme.colors.textSecondary, ...theme.typography.caption, textAlign: 'center' },
}));
