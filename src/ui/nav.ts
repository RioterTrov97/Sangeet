import { router } from 'expo-router';

import type { MusicItem } from '../youtube/models';
import { isPlayerOpen } from './playerOpen';
import { rememberPreview } from './preview';
import { passGate } from './tapGate';

/** Opens a page or modal from a tap. Every tap goes through here: a second one while the first is still sliding in does nothing. */
export function go(href: Parameters<typeof router.push>[0]): void {
  if (passGate()) router.push(href);
}

let playerComing = 0;
/** Opens the full player unless it is open or on its way. Not held back by a page that is opening: what was tapped plays, so it shows. */
export function openPlayer(): void {
  const now = Date.now();
  if (isPlayerOpen() || now - playerComing < 800) return;
  playerComing = now;
  passGate(); // a page tapped right after must not open on top
  router.push('/player');
}

export const openAlbum = (id: string) => go({ pathname: '/album/[id]', params: { id } });
export const openArtist = (id: string) => go({ pathname: '/artist/[id]', params: { id } });
export const openPlaylist = (id: string) => go({ pathname: '/playlist/[id]', params: { id } });

/** Opens the page of an album, artist or playlist, which shows the tapped cover and name while it loads. */
export function openItem(item: MusicItem): void {
  rememberPreview(item);
  if (item.kind === 'album') openAlbum(item.id);
  else if (item.kind === 'artist') openArtist(item.id);
  else if (item.kind === 'playlist') openPlaylist(item.id);
}
