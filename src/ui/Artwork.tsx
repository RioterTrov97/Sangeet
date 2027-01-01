import { Image } from 'expo-image';
import { useState } from 'react';
import { PixelRatio, Platform, View, type ImageStyle, type StyleProp } from 'react-native';

import { rebaseLocalArt } from '../local';
import { hasLetterbox, pickArtwork, ytimgFallbacks } from '../youtube/mappers/common';
import type { Artwork as ArtworkModel } from '../youtube/models';

/** Zoom that crops the 45 px bars off a 480x360 (4:3) frame holding a 16:9 picture, leaving a square. */
const BAR_ZOOM = 360 / 270;

/** The URL `Artwork` requests for `art` at `size` (so it can be prefetched into the same cache entry). */
export const artworkUri = (art: ArtworkModel[], size: number): string | undefined => pickArtwork(art, Math.min(1200, Math.round(size * Math.min(PixelRatio.get(), 3))));

/** The copy of a picture that was last on screen, whatever its size (phone only). */
const onScreen = new Map<string, string>();
const REMEMBER = 300;
function rememberShown(art: ArtworkModel[], uri: string): void {
  const key = art[0]?.url;
  if (!key || Platform.isTV) return;
  onScreen.delete(key);
  onScreen.set(key, uri);
  if (onScreen.size > REMEMBER) onScreen.delete(onScreen.keys().next().value!);
}
/** A copy of `art` that is already loaded: stands in while a larger one loads, so a tapped cover never turns grey. */
export const shownCopy = (art: ArtworkModel[]): { uri: string } | undefined => {
  const uri = art[0] && onScreen.get(art[0].url);
  return uri ? { uri } : undefined;
};
/** From this size on a cover fills in from its smaller copy. */
const LARGE = 200;

/**
 * Picks the artwork URL for the display size at the device pixel ratio (square YT Music art when the item has it, else a
 * bar-free video frame), recycles by URL in lists, and falls back sddefault -> hqdefault (zoomed to hide the bars)
 * when maxresdefault does not exist for a video.
 */
export function Artwork({ art, size = 48, round = false, wide = false, style, saved, preferSaved, before }: { art: ArtworkModel[]; size?: number; round?: boolean; /** 16:9 box, `size` wide (videos). */ wide?: boolean; style?: StyleProp<ImageStyle>; /** On-device copy (file uri): tried first when `preferSaved` (offline), else after the remote ones fail. */ saved?: string; preferSaved?: boolean; /** What this place showed until now: stays until `art` has loaded. */ before?: ArtworkModel[] }) {
  const raw = artworkUri(art, size);
  // A cover of a song from this iPhone is a file in the app's container, whose path changes with an update: point it at the current one.
  const remote = raw ? rebaseLocalArt(raw) : raw;
  const base = saved && (preferSaved || !remote) ? saved : remote;
  const [failed, setFailed] = useState({ base, step: 0 });
  const step = failed.base === base ? failed.step : 0;
  const chain = !base ? [] : base === saved ? [saved, ...(remote ? [remote, ...ytimgFallbacks(remote)] : [])] : [base, ...ytimgFallbacks(base), ...(saved ? [saved] : [])];
  const uri = chain[Math.min(step, chain.length - 1)];
  const image = (extra?: StyleProp<ImageStyle>) => (
    <Image
      source={uri ? { uri } : undefined}
      style={[{ width: size, height: wide ? Math.round((size * 9) / 16) : size, borderRadius: round ? size / 2 : 4, backgroundColor: '#282828' }, style, extra]}
      contentFit="cover"
      placeholder={size >= LARGE ? shownCopy(art) : before && shownCopy(before)}
      placeholderContentFit="cover"
      onLoad={() => uri && rememberShown(art, uri)}
      cachePolicy={Platform.isTV ? 'disk' : 'memory-disk'}
      transition={120}
      recyclingKey={uri}
      accessible={false}
      onError={() => setFailed({ base, step: Math.min(step + 1, chain.length - 1) })}
    />
  );
  // In a 16:9 box `cover` already crops the bars off.
  if (!wide && uri && hasLetterbox(uri)) {
    return (
      <View style={[{ width: size, height: size, overflow: 'hidden', borderRadius: round ? size / 2 : 4 }, style as object]}>
        {image({ transform: [{ scale: BAR_ZOOM }], borderRadius: 0 })}
      </View>
    );
  }
  return image();
}
