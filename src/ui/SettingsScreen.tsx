import Constants from 'expo-constants';
import { Pressable, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useAuth } from '../auth/store';
import { useAutoCache } from '../downloads/autoCache';
import { fmtBytes } from '../downloads/format';
import { usedBytes, useDownloads } from '../downloads/manager';
import { useLyricsSources } from '../lyrics/settings';
import { useMixSettings } from '../mixes/settings';
import { LANGUAGE_OPTIONS, REGION_OPTIONS, labelFor, useContentLocale } from '../youtube/contentLocale';
import { AUDIO_LABEL, audioChoice, audioOptions } from '../youtube/formats';
import { highQualitySeen } from '../youtube/resolver/quality';
import { useQuality } from '../youtube/resolver/qualitySettings';
import { useServerConfig } from '../youtube/resolver/serverConfig';
import { useUpdate } from '../update/store';
import { AccountAvatar } from './AvatarMenu';
import { DegradedBanner } from './BackupServerSection';
import { Icon } from './Icon';
import { Group, NavRow, SettingsPage } from './settings/parts';
import { localeNote, SETTINGS_PAGES, sourcesNote, type SettingsPageId } from './settings/summary';
import { updatesAvailable } from './UpdatesSection';
import { go } from './nav';

const open = (page: SettingsPageId) => go(`/settings/${page}` as never);

function AccountRow() {
  const { theme } = useUnistyles();
  const { status, account } = useAuth();
  const [name, sub] =
    status === 'signedIn' ? [account?.name ?? 'YouTube Music', account?.handle ?? 'YouTube Music account'] : status === 'expired' ? ['Sign in again', 'Your session expired'] : ['Not signed in', 'Sign in for your own library'];
  return (
    <Pressable style={({ pressed }) => [styles.account, pressed && styles.pressed]} onPress={() => open('account')} accessibilityRole="button" accessibilityLabel={`Account. ${name}, ${sub}`}>
      <AccountAvatar size={56} />
      <View style={styles.accountText}>
        <Text style={styles.name} numberOfLines={1}>{name}</Text>
        <Text style={styles.sub} numberOfLines={1}>{sub}</Text>
      </View>
      <Icon name="chevron.right" size={14} tintColor={theme.colors.textTertiary} />
    </Pressable>
  );
}

/** Settings: the account, then a short list of pages with their current values (the pages are in settings/pages.tsx). */
export function SettingsScreen() {
  const audio = audioOptions(highQualitySeen());
  const quality = useQuality((q) => AUDIO_LABEL[audioChoice(q.audio, audio)]);
  const used = useDownloads((s) => (s.rev, usedBytes())) + useAutoCache((s) => s.bytes);
  const sources = useLyricsSources((s) => s.sources.filter((x) => x.enabled).length);
  const mixSize = useMixSettings((s) => s.size);
  const { lang, region } = useContentLocale();
  const server = useServerConfig((s) => !!s.url && s.hasToken);
  const release = useUpdate((u) => u.release);
  const row = (page: SettingsPageId) => ({ label: SETTINGS_PAGES[page], onPress: () => open(page) });
  return (
    <SettingsPage title="Settings">
      <DegradedBanner />
      <AccountRow />
      <Group title="Music">
        <NavRow {...row('quality')} icon="waveform" value={quality} />
        <NavRow {...row('downloads')} icon="arrow.down.circle" value={fmtBytes(used)} />
        <NavRow {...row('lyrics')} icon="quote.bubble" value={sourcesNote(sources)} />
        <NavRow {...row('mixes')} icon="square.stack.fill" value={`${mixSize} songs each`} />
      </Group>
      <Group title="App">
        <NavRow {...row('appearance')} icon="paintpalette" />
        <NavRow {...row('language')} icon="globe" value={localeNote(labelFor(LANGUAGE_OPTIONS, lang), labelFor(REGION_OPTIONS, region))} />
        {updatesAvailable() ? <NavRow {...row('updates')} icon="arrow.up.circle.fill" value={release ? `v${release.version} available` : 'Up to date'} /> : null}
      </Group>
      <Group title="Help">
        <NavRow {...row('server')} icon="externaldrive.connected.to.line.below" value={server ? 'On' : 'Off'} />
        <NavRow label="Diagnostics" icon="doc.text.magnifyingglass" value="Logs, health" onPress={() => go('/diagnostics')} />
        <NavRow {...row('about')} icon="info.circle" value={`v${Constants.expoConfig?.version ?? '0.1.0'}`} />
      </Group>
    </SettingsPage>
  );
}

const styles = StyleSheet.create((theme) => ({
  pressed: { opacity: 0.6 },
  account: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.sm },
  accountText: { flex: 1 },
  name: { color: theme.colors.text, ...theme.typography.heading },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
}));
