import type { SFSymbol } from 'expo-symbols';
import { router } from 'expo-router';
import { View } from 'react-native';
import { StyleSheet, useUnistyles } from 'react-native-unistyles';

import { useLibraryStore } from '../../library/store';
import { entrySheet, entryTitle } from '../actions';
import { songCount } from '../DownloadRows';
import { Icon } from '../Icon';
import { itemSubtitle } from '../itemText';
import { CARD, Card } from '../Layout';
import { LikedTile } from '../LikedTile';
import { MixTile } from '../mixes/MixTile';
import { openItem } from '../nav';
import { PlaylistCover } from '../PlaylistCover';
import { playSong } from '../playSong';
import { CardRow } from '../Shelf';
import { placeKey, type Place } from './usePlaces';

export const openMix = (id: string) => router.push({ pathname: '/mixes/[id]', params: { id } } as never);

function open(e: Place['entry'], source: string): void {
  switch (e.kind) {
    case 'liked': return router.push('/liked');
    case 'downloads': return router.push('/downloads');
    case 'device': return router.push('/on-device');
    case 'local': return router.push({ pathname: '/local/[id]', params: { id: e.pl.id } });
    case 'mix': return openMix(e.id);
    case 'track': return playSong([e], 0, { source });
    default: return openItem(e);
  }
}

function IconTile({ name }: { name: SFSymbol }) {
  const { theme } = useUnistyles();
  return (
    <View style={styles.tile}>
      <Icon name={name} size={CARD.cover * 0.4} tintColor={theme.colors.accent} />
    </View>
  );
}

function PlaceCard({ place: { entry: e, covers, sub, open: openOwn }, source }: { place: Place; source: string }) {
  const liked = useLibraryStore((s) => (e.kind === 'liked' ? s.liked.length : 0));
  const size = CARD.cover;
  const cover =
    e.kind === 'liked' ? <LikedTile size={size} count={liked} />
    : e.kind === 'downloads' ? <IconTile name="arrow.down.circle" />
    : e.kind === 'device' ? <IconTile name="iphone" />
    : e.kind === 'mix' ? <MixTile id={e.id} title={e.title} size={size} />
    : e.kind === 'local' ? <PlaylistCover art={e.pl.art} size={size} />
    : covers?.length ? <PlaylistCover art={covers} size={size} />
    : undefined;
  const caption = sub ?? (e.kind === 'liked' ? songCount(liked) : e.kind === 'local' ? songCount(e.pl.count) : e.kind === 'downloads' || e.kind === 'device' || e.kind === 'mix' ? undefined : itemSubtitle(e));
  return <Card art={'artwork' in e ? e.artwork : []} cover={cover} round={e.kind === 'artist'} title={e.kind === 'mix' ? e.title : entryTitle(e)} subtitle={caption} onPress={openOwn ?? (() => open(e, source))} onLongPress={e.kind === 'mix' ? undefined : () => entrySheet(e)} />;
}

/** A shelf of places to play from: albums, playlists (also local ones), and the built-in Library tiles. */
export function PlaceShelf({ title, places, source, action, onAction }: { title: string; places: Place[]; source: string; action?: string; onAction?: () => void }) {
  return <CardRow title={title} action={action} onAction={onAction} items={places} keyOf={placeKey} render={(p) => <PlaceCard place={p} source={source} />} />;
}

const styles = StyleSheet.create((theme) => ({
  tile: { width: CARD.cover, height: CARD.cover, borderRadius: theme.radii.sm, backgroundColor: theme.colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
}));
