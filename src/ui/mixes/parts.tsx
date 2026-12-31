import { router } from 'expo-router';
import { Pressable, Switch, Text, View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { removeGroupDownload } from '../../downloads/manager';
import { useNet } from '../../downloads/net';
import { createLocalPlaylist } from '../../library/store';
import { setMixOffline } from '../../mixes';
import { useMixSettings } from '../../mixes/settings';
import { playTracks } from '../../player';
import { showNotice } from '../../util/notice';
import type { Track } from '../../youtube/models';
import { IconButton, PlayButton } from '../Controls';
import { tap } from '../haptic';
import { Icon } from '../Icon';

/** Save as playlist, shuffle and play for a list of songs. */
export function MixActions({ tracks, name, source }: { tracks: Track[]; name: string; source: string }) {
  const { theme } = useUnistyles();
  const save = () => {
    const id = createLocalPlaylist(name, tracks);
    showNotice(`Saved as "${name}"`, 4000, { label: 'Open', onPress: () => router.push({ pathname: '/local/[id]', params: { id } }) });
  };
  const play = (shuffle: boolean) => (tap(), void playTracks(tracks, 0, { source, sourceName: name, shuffle }));
  return (
    <View style={styles.actions}>
      <Pressable style={styles.pill} hitSlop={6} onPress={save} accessibilityRole="button" accessibilityLabel={`Save ${name} as a playlist`}>
        <Icon name="text.badge.plus" size={16} tintColor={theme.colors.text} />
        <Text style={styles.pillText}>Save as playlist</Text>
      </Pressable>
      <View style={styles.flex} />
      <IconButton name="shuffle" size={24} label="Shuffle" onPress={() => play(true)} />
      <PlayButton size={56} label="Play" onPress={() => play(false)} />
    </View>
  );
}

/** Switch that keeps the songs of a mix downloaded as the mix changes. */
export function KeepOffline({ id, label = 'Keep this mix offline' }: { id: string; label?: string }) {
  const { theme } = useUnistyles();
  const on = useMixSettings((s) => s.offline.includes(id));
  const wifi = useNet((s) => s.wifi);
  const set = (v: boolean) => {
    setMixOffline(id, v);
    if (!v) removeGroupDownload({ kind: 'mix', id });
    else if (!wifi) showNotice('The songs are saved when you are on Wi-Fi');
  };
  return (
    <View style={styles.keep}>
      <View style={styles.flex}>
        <Text style={styles.keepTitle}>{label}</Text>
        <Text style={styles.sub}>Updates itself on Wi-Fi</Text>
      </View>
      <Switch value={on} onValueChange={set} accessibilityLabel={label} trackColor={{ true: theme.colors.accent }} />
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  flex: { flex: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg, marginTop: theme.spacing.md },
  pill: { height: 36, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg, borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceElevated },
  pillText: { color: theme.colors.text, ...theme.typography.body },
  keep: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, marginTop: theme.spacing.md },
  keepTitle: { color: theme.colors.text, ...theme.typography.bodyLarge },
  sub: { color: theme.colors.textSecondary, ...theme.typography.body },
}));
