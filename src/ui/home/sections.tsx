import { useMemo } from 'react';
import { router } from 'expo-router';

import { useAuth } from '../../auth/store';
import { dedupeInto, homeMixes, type HomeRowId } from '../../home/layout';
import { freshOnly, newFromFollowed, type TopArtist } from '../../home/personalize';
import { listMixes, type MixSummary } from '../../mixes';
import type { Album, MusicItem, Playlist, Track } from '../../youtube/models';
import { useBecause, useFollowedReleases } from '../../youtube/queries';
import { itemSheet, trackSheet } from '../actions';
import { itemSubtitle } from '../itemText';
import { CARD, Card } from '../Layout';
import { MixTile } from '../mixes/MixTile';
import { useBuilt } from '../mixes/useMixes';
import { openPlaylist } from '../nav';
import { CardRow, Shelf } from '../Shelf';
import { useBusy } from '../useBusy';
import type { Mood } from '../../youtube/api';
import { ChartPanel, ChartPlaylists, Genres, Spotlight, Tiles, TopArtists, Videos } from './discover';
import { ShelfSkeleton, SongsSkeleton, useLogOnce } from './parts';
import { HeroCard, PickArtistsCard, playArtistMix, SignInCard, type Hero } from './cards';
import { openMix, PlaceShelf } from './PlaceShelf';
import { QuickPages } from './QuickPages';
import type { Personal } from './usePersonal';
import { useJumpBack, usePinned, useReadyOffline } from './usePlaces';

/** Everything the sections need, prepared by HomeScreen so rows do not repeat each other. */
export type HomeContent = {
  signedIn: boolean;
  personal: Personal;
  quick: { title: string; tracks: Track[] };
  quickLoading: boolean;
  hero?: Hero;
  /** From the account's feed: see `accountFeed`. */
  listenAgain: MusicItem[];
  mixes: Playlist[];
  topSongs: Track[];
  newReleases: Album[];
  spotlight: Album[];
  moreReleases: Album[];
  genres: Mood[];
  videos: MusicItem[];
  /** Discover is showing. */
  discover: boolean;
  /** Item keys already shown in Quick picks. */
  exclude: Set<string>;
  /** Top songs, releases and videos are still loading. */
  loading: boolean;
};

export type SectionId = Exclude<HomeRowId, 'feed'>;
export type SectionProps = { id: SectionId; content: HomeContent; onDiscover: () => void; onDismissSignIn: () => void };

export function HomeSection({ id, content: c, onDiscover, onDismissSignIn }: SectionProps) {
  switch (id) {
    case 'quick':
      return c.quick.tracks.length ? <QuickPages first title={c.quick.title} tracks={c.quick.tracks} source="home-quick" /> : c.quickLoading ? <SongsSkeleton /> : null;
    case 'hero':
      return c.hero ? <HeroCard hero={c.hero} /> : null;
    case 'pick':
      return <PickArtistsCard />;
    case 'signin':
      return <SignInCard onDismiss={onDismissSignIn} />;
    case 'jump':
      return <JumpBack listenAgain={c.listenAgain} />;
    case 'pinned':
      return <Pinned />;
    case 'made':
      return <MadeForYou content={c} />;
    case 'because':
      return c.personal.seeds[0] ? <Because seed={c.personal.seeds[0]} recent={c.personal.recent} exclude={c.exclude} /> : null;
    case 'followedNew':
      return <FollowedNew personal={c.personal} exclude={c.exclude} />;
    case 'offline':
      return <ReadyOffline />;
    case 'artists':
      return <Shelf title="Your artists" items={c.personal.artistItems.slice(0, 12)} source="home-artists" {...(c.signedIn ? undefined : { action: 'Edit', onAction: () => router.push('/pick-artists' as never) })} />;
    case 'topSongs':
      return <ChartPanel songs={c.topSongs} loading={c.loading} />;
    case 'spotlight':
      return <Spotlight albums={c.spotlight} loading={c.loading} />;
    case 'singles':
      return <Tiles title="More new music" items={c.moreReleases} source="home-new" />;
    case 'genres':
      return <Genres genres={c.genres} />;
    case 'newReleases':
      return c.loading ? <ShelfSkeleton /> : <Shelf title="New releases" items={c.newReleases} source="home-new" action="Discover" onAction={onDiscover} />;
    case 'videos':
      return c.loading ? <ShelfSkeleton /> : <Videos videos={c.videos} />;
    case 'popularArtists':
      return <TopArtists />;
    case 'charts':
      return <ChartPlaylists large={c.discover} />;
  }
}

function JumpBack({ listenAgain }: { listenAgain: MusicItem[] }) {
  return <PlaceShelf title="Jump back in" places={useJumpBack(listenAgain)} source="home-recent" />;
}

function Pinned() {
  const { pinned, places } = usePinned();
  // Pins are set in the Library (long press), so that is where they are edited.
  const link = { action: pinned ? 'Edit' : 'See all', onAction: () => router.navigate('/library') };
  return <PlaceShelf title={pinned ? 'Pinned' : 'Your playlists'} places={places} source="home-pinned" {...link} />;
}

function ReadyOffline() {
  return <PlaceShelf title="Ready offline" places={useReadyOffline()} source="home-offline" action="Downloads" onAction={() => router.push('/downloads')} />;
}

type Made = { key: string; mix: MixSummary } | { key: string; playlist: Playlist } | { key: string; artist: TopArtist };
const ARTIST_MIXES = 6;

/** Your Mixes from what is played here, YouTube's mixes for the account, then a radio for each of the most played artists. */
function MadeForYou({ content: { mixes, personal, hero } }: { content: HomeContent }) {
  const own = useBuilt(listMixes); // built again when Home comes back into view, so cards never move under a finger
  const items = useMemo<Made[]>(() => {
    const big = hero?.kind === 'artist' ? hero.artist.id : undefined; // already the large card
    return [
      ...homeMixes(own).map((mix) => ({ key: mix.id, mix })),
      ...mixes.map((playlist) => ({ key: playlist.id, playlist })),
      ...personal.artists.filter((a) => a.id !== big).slice(0, ARTIST_MIXES).map((artist) => ({ key: artist.id, artist })),
    ];
  }, [own, mixes, personal.artists, hero]);
  const all = own.some((m) => m.id !== 'skipped') ? { action: 'See all', onAction: () => router.push('/mixes' as never) } : undefined;
  return <CardRow title="Made for you" {...all} items={items} keyOf={(m) => m.key} render={(m) => ('mix' in m ? <MixCard mix={m.mix} /> : 'artist' in m ? <ArtistMixCard artist={m.artist} /> : <MixPlaylistCard playlist={m.playlist} />)} />;
}

const MixCard = ({ mix: m }: { mix: MixSummary }) => <Card art={[]} cover={<MixTile id={m.id} title={m.title} size={CARD.cover} />} title={m.title} subtitle={m.subtitle} onPress={() => openMix(m.id)} />;

const MixPlaylistCard = ({ playlist: p }: { playlist: Playlist }) => <Card art={p.artwork} title={p.title} subtitle={itemSubtitle(p)} onPress={() => openPlaylist(p.id)} onLongPress={() => itemSheet(p)} />;

function ArtistMixCard({ artist: a }: { artist: TopArtist }) {
  const [busy, run] = useBusy();
  return <Card art={a.topTrack.artwork} title={`${a.name} Mix`} subtitle="Artist radio" busy={busy} onPress={() => run(() => playArtistMix(a))} onLongPress={() => trackSheet(a.topTrack)} />;
}

/** Latest releases of followed artists (cached ~12h per artist); hidden until something recent shows up. */
function FollowedNew({ personal, exclude }: { personal: Personal; exclude: Set<string> }) {
  const signedIn = useAuth((s) => s.status === 'signedIn');
  const { releases } = useFollowedReleases(personal.followed, signedIn ? 16 : 8); // signed in: subscriptions are followed artists too
  const items = useMemo(() => dedupeInto(newFromFollowed(releases, new Date().getFullYear() - 1), new Set(exclude), { min: 2 }), [releases, exclude]);
  return <Shelf title="New from artists you follow" items={items} source="home-followed" />;
}

function Because({ seed, recent, exclude }: { seed: Track; recent: Track[]; exclude: Set<string> }) {
  const q = useBecause(seed.id);
  useLogOnce(q.isError, `because ${seed.id}`, q.error);
  const items = useMemo(() => dedupeInto(freshOnly(q.data ?? [], seed.id, recent), new Set(exclude), { min: 4 }), [q.data, seed.id, recent, exclude]);
  if (q.isLoading) return <ShelfSkeleton />;
  return <Shelf title={`Because you like ${seed.title}`} items={items} source="home-because" />;
}
