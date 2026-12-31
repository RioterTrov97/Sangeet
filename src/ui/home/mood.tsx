import { useMemo, useState } from 'react';
import { LayoutAnimation, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { StyleSheet } from 'react-native-unistyles';

import { moodLook, songArtists, type MoodBlock } from '../../home/discover';
import { playTracks } from '../../player';
import type { Mood } from '../../youtube/api';
import type { MusicItem, Shelf as ShelfModel, Track } from '../../youtube/models';
import { useMoodSongs } from '../../youtube/queries';
import { itemSheet } from '../actions';
import { Icon } from '../Icon';
import { itemSubtitle, itemTitle } from '../itemText';
import { Card, SectionTitle } from '../Layout';
import { MoodShapes } from '../MoodTile';
import { moodIcon } from '../moodTileArt';
import { openItem } from '../nav';
import { playSong } from '../playSong';
import { Shelf } from '../Shelf';
import { TrackRow } from '../TrackRow';
import { Tiles } from './discover';
import { SongsSkeleton, useLogOnce } from './parts';
import { QuickPages } from './QuickPages';

type Props = { mood: Mood; color: string; shelves: ShelfModel[]; block: MoodBlock };

/** One block of a mood on Home (see `moodBlocks` for their order). */
export function MoodBlockView({ mood, color, shelves, block }: Props) {
  // Shared by the play card, the songs and the artists: one request.
  const q = useMoodSongs(mood.params, shelves);
  useLogOnce(q.isError && block.kind === 'songs', `${mood.title} songs`, q.error);
  const songs = q.data ?? NONE;
  const source = `home-mood-${mood.title}`;
  switch (block.kind) {
    case 'hero':
      return <MoodHero mood={mood} color={color} songs={songs} loading={q.isLoading} source={source} />;
    case 'songs':
      return q.isLoading ? <SongsSkeleton under /> : <MoodSongs key={mood.title} title={`${mood.title} songs`} style={moodLook(mood.title).songs} songs={songs} source={source} />;
    case 'artists':
      return <MoodArtists songs={songs} source={source} />;
    case 'shelf':
      return block.style === 'grid' ? <CoverGrid title={block.shelf.title} items={block.shelf.items} source={source} /> : <Shelf title={block.shelf.title} items={block.shelf.items} source={source} large={block.style === 'large'} />;
  }
}
const NONE: Track[] = [];

/** The mood's name on its colour, with Play and Shuffle for its songs. */
function MoodHero({ mood, color, songs, loading, source }: { mood: Mood; color: string; songs: Track[]; loading: boolean; source: string }) {
  const opts = { source, sourceName: `${mood.title} songs` };
  const play = (shuffle: boolean) => songs.length && void playTracks(songs, 0, { ...opts, shuffle });
  return (
    <View style={[styles.hero, { backgroundColor: color }]}>
      <MoodShapes title={mood.title} color={color} />
      <Icon name={moodIcon(mood.title) as never} size={26} tintColor="#fff" />
      <Text style={styles.heroTitle} numberOfLines={1} accessibilityRole="header">{mood.title}</Text>
      <Text style={styles.heroLine} numberOfLines={1}>{moodLook(mood.title).line}</Text>
      {loading || songs.length ? (
        <View style={[styles.buttons, loading && styles.dim]}>
          <Pressable style={({ pressed }) => [styles.btn, pressed && styles.pressed]} disabled={loading} onPress={() => play(false)} accessibilityRole="button" accessibilityLabel={`Play ${mood.title} songs`}>
            <Icon name="play.fill" size={16} tintColor="#000" />
            <Text style={styles.btnText}>Play</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [styles.btn, styles.btnQuiet, pressed && styles.pressed]} disabled={loading} onPress={() => play(true)} accessibilityRole="button" accessibilityLabel={`Shuffle ${mood.title} songs`}>
            <Icon name="shuffle" size={16} tintColor="#fff" />
            <Text style={[styles.btnText, styles.btnTextQuiet]}>Shuffle</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const LIST_SHOWN = 6;
const TILES_SHOWN = 8;

function MoodSongs({ title, style, songs, source }: { title: string; style: 'tiles' | 'list' | 'pages'; songs: Track[]; source: string }) {
  const [all, setAll] = useState(false);
  if (!songs.length) return null;
  if (style === 'pages') return <QuickPages title={title} tracks={songs} source={source} />;
  const limit = style === 'tiles' ? TILES_SHOWN : LIST_SHOWN;
  const toggle = () => {
    LayoutAnimation.configureNext(LayoutAnimation.create(260, 'easeInEaseOut', 'opacity'));
    setAll((v) => !v);
  };
  const more = songs.length > limit ? { action: all ? 'Show less' : 'Show more', onAction: toggle } : undefined;
  const shown = all ? songs : songs.slice(0, limit);
  if (style === 'tiles') return <Tiles title={title} items={shown} queue={songs} source={source} {...more} />;
  return (
    <View>
      <SectionTitle title={title} {...more} />
      {shown.map((t, i) => (
        <TrackRow key={t.id} track={t} onPress={() => playSong(songs, i, { source, sourceName: title })} />
      ))}
    </View>
  );
}

const MIN_ARTISTS = 3;
function MoodArtists({ songs, source }: { songs: Track[]; source: string }) {
  const artists = useMemo(() => songArtists(songs), [songs]);
  return artists.length >= MIN_ARTISTS ? <Shelf title="Artists in this mood" items={artists} source={source} /> : null;
}

const GRID_SHOWN = 4;
/** Two columns of large covers. */
function CoverGrid({ title, items, source }: { title: string; items: MusicItem[]; source: string }) {
  const { width } = useWindowDimensions();
  const [all, setAll] = useState(false);
  const size = Math.floor((width - 16 * 3) / 2);
  const more = items.length > GRID_SHOWN ? { action: all ? 'Show less' : 'Show more', onAction: () => setAll((v) => !v) } : undefined;
  return (
    <View>
      <SectionTitle title={title} {...more} />
      <View style={styles.grid}>
        {(all ? items : items.slice(0, GRID_SHOWN)).map((it) => (
          <Card key={`${it.kind}-${it.id}`} art={it.artwork} size={size} round={it.kind === 'artist'} title={itemTitle(it)} subtitle={itemSubtitle(it)} onPress={() => (it.kind === 'track' ? playSong([it], 0, { source }) : openItem(it))} onLongPress={() => itemSheet(it)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create((theme) => ({
  hero: { marginTop: theme.spacing.sm, marginHorizontal: theme.spacing.lg, padding: 20, borderRadius: theme.radii.lg, overflow: 'hidden' },
  heroTitle: { color: '#fff', ...theme.typography.display, marginTop: theme.spacing.sm },
  heroLine: { color: 'rgba(255,255,255,0.9)', ...theme.typography.body },
  buttons: { flexDirection: 'row', gap: theme.spacing.md, marginTop: theme.spacing.lg },
  btn: { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, height: 44, paddingHorizontal: 20, borderRadius: 22, backgroundColor: '#fff' },
  btnQuiet: { backgroundColor: 'rgba(0,0,0,0.32)' },
  btnText: { color: '#000', ...theme.typography.body, fontFamily: theme.typography.heading.fontFamily },
  btnTextQuiet: { color: '#fff' },
  dim: { opacity: 0.5 },
  pressed: { opacity: 0.7 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.lg, rowGap: theme.spacing.xl, paddingHorizontal: theme.spacing.lg },
}));
