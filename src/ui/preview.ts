import type { Artwork, MusicItem } from '../youtube/models';
import { itemTitle } from './itemText';

/** What a tapped card already showed, for the page it opens. */
export type Preview = { title: string; art: Artwork[] };

const MAX = 50;
const seen = new Map<string, Preview>();

export function rememberPreview(item: MusicItem): void {
  if (item.kind === 'track') return;
  const key = `${item.kind}:${item.id}`;
  seen.delete(key);
  seen.set(key, { title: itemTitle(item), art: item.artwork });
  if (seen.size > MAX) seen.delete(seen.keys().next().value!);
}

export const previewOf = (kind: 'album' | 'artist' | 'playlist', id: string): Preview | undefined => seen.get(`${kind}:${id}`);
