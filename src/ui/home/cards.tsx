import { Pressable, Text, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import type { TopArtist } from '../../home/personalize';
import type { Playlist } from '../../youtube/models';
import { useCharts } from '../../youtube/queries';
import { openEntryPlaying } from '../actions';
import { Artwork } from '../Artwork';
import { PlayButton } from '../Controls';
import { itemSubtitle } from '../itemText';
import { tap } from '../haptic';
import { go } from '../nav';
import { openPlaying } from '../opening';
import { Touch } from '../Touch';

/** The wide cards on For you: the mix to start with one tap, the artist picker and the sign in offer. */

export type Hero = { kind: 'supermix'; playlist: Playlist } | { kind: 'artist'; artist: TopArtist };

/** Plays an artist's most played song and lets its radio carry on. */
export const playArtistMix = (a: TopArtist) =>
  openPlaying({ title: a.topTrack.title, subtitle: itemSubtitle(a.topTrack), art: a.topTrack.artwork, track: a.topTrack }, () => ({ tracks: [a.topTrack], opts: { source: 'home-mix', sourceName: `${a.name} Mix` } }));

export function HeroCard({ hero }: { hero: Hero }) {
  const mix = hero.kind === 'supermix';
  const title = mix ? 'Your Supermix' : `${hero.artist.name} Mix`;
  const play = () => (tap(), mix ? openEntryPlaying(hero.playlist, title, 'Loading your mix…') : playArtistMix(hero.artist));
  return (
    <Touch style={[styles.card, styles.hero, mix ? styles.violet : styles.amber]} onPress={play} accessible={false}>
      <View style={[styles.disc, styles.discOuter]} pointerEvents="none" />
      <View style={[styles.disc, styles.discInner]} pointerEvents="none" />
      <View style={styles.heroText}>
        <Text style={styles.heroSub} numberOfLines={1}>{mix ? 'Made by YouTube Music' : 'Your most played artist'}</Text>
        <Text style={styles.heroTitle} numberOfLines={1}>{title}</Text>
        <Text style={styles.heroSub} numberOfLines={1}>{mix ? 'Endless songs picked for you' : `${hero.artist.name} and songs like it`}</Text>
      </View>
      <PlayButton label={`Play ${title}`} onPress={play} />
    </Touch>
  );
}

function Button({ label, onPress, quiet }: { label: string; onPress: () => void; quiet?: boolean }) {
  return (
    <Pressable style={({ pressed }) => [styles.btn, quiet && styles.btnQuiet, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Text style={[styles.btnText, quiet && styles.btnTextQuiet]}>{label}</Text>
    </Pressable>
  );
}

const FACES = 5;

/** First open without an account: the way to a personal Home. */
export function PickArtistsCard() {
  const faces = (useCharts().data?.artists ?? []).slice(0, FACES);
  return (
    <View style={[styles.card, styles.green]}>
      {faces.length ? (
        <View style={styles.faces} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {faces.map((a, i) => (
            <View key={a.id} style={[styles.face, i > 0 && styles.faceNext]}>
              <Artwork art={a.artwork} size={48} round />
            </View>
          ))}
        </View>
      ) : null}
      <Text style={styles.heroTitle}>Pick artists you like</Text>
      <Text style={[styles.heroSub, styles.lead]}>Fill Home with their music, no account needed.</Text>
      <View style={styles.buttons}>
        <Button label="Choose artists" onPress={() => go('/pick-artists' as never)} />
      </View>
    </View>
  );
}

export function SignInCard({ onDismiss }: { onDismiss: () => void }) {
  return (
    <View style={[styles.card, styles.grey]}>
      <Text style={styles.signTitle}>Already use YouTube Music?</Text>
      <Text style={[styles.signBody, styles.lead]}>Sign in to see your playlists and mixes here.</Text>
      <View style={styles.buttons}>
        <Button label="Sign in" onPress={() => go('/signin')} />
        <Button label="Not now" quiet onPress={onDismiss} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  card: { marginTop: theme.spacing.xl, marginHorizontal: theme.spacing.lg, padding: 20, borderRadius: theme.radii.lg, overflow: 'hidden' },
  hero: { height: 136, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg },
  violet: { backgroundColor: '#3A2A66' },
  amber: { backgroundColor: '#6B3F12' },
  green: { backgroundColor: '#17402F' },
  grey: { marginTop: theme.spacing.xxl, backgroundColor: theme.colors.surfaceHigh },
  disc: { position: 'absolute', borderRadius: theme.radii.full },
  discOuter: { width: 216, height: 216, right: -60, top: -40, backgroundColor: 'rgba(255,255,255,0.05)' },
  discInner: { width: 156, height: 156, right: -30, top: -10, backgroundColor: 'rgba(255,255,255,0.07)' },
  heroText: { flex: 1 },
  heroTitle: { color: theme.colors.text, ...theme.typography.title, marginVertical: 2 },
  heroSub: { color: 'rgba(255,255,255,0.86)', ...theme.typography.body },
  faces: { flexDirection: 'row', marginBottom: theme.spacing.lg },
  face: { borderRadius: theme.radii.full, borderWidth: 2, borderColor: '#17402F' },
  faceNext: { marginLeft: -12 },
  lead: { marginTop: 2, marginBottom: theme.spacing.lg },
  signTitle: { color: theme.colors.text, ...theme.typography.heading },
  signBody: { color: theme.colors.textSecondary, ...theme.typography.body },
  buttons: { flexDirection: 'row', gap: theme.spacing.md },
  btn: { height: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center', backgroundColor: theme.colors.text },
  btnQuiet: { backgroundColor: '#383838' },
  btnText: { color: '#000', ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
  btnTextQuiet: { color: theme.colors.text },
  pressed: { opacity: 0.7 },
}));
