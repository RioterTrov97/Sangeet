import { pickArtwork } from '../youtube/mappers/common';
import type { Track } from '../youtube/models';

/** What the Home Screen widgets show; decoded in modules/home-widgets/plugin/widget/SangeetWidgets.swift. */
export type WidgetSong = { id: string; title: string; artist: string; artwork?: string };
export type WidgetSnapshot = {
  current: WidgetSong | null;
  /** Epoch ms until which the widget may show Pause; 0 when nothing plays. It ends by itself, in case iOS kills the app mid-song. */
  playingUntil: number;
  recents: WidgetSong[];
};

export type WidgetInput = {
  /** The song Resume would start. */
  track: Track | undefined;
  playing: boolean;
  position: number;
  duration: number;
  history: Track[];
  /** The cover saved with a download, which also works offline. */
  savedArt?: (id: string) => string | undefined;
};

const RECENTS = 4;
/** Loading between two songs must not flip the button to Play. */
const GRACE_MS = 60_000;

export function buildSnapshot(p: WidgetInput, now: number): WidgetSnapshot {
  const song = (t: Track): WidgetSong => ({
    id: t.id,
    title: t.title,
    artist: t.artists.map((a) => a.name).join(', '),
    artwork: p.savedArt?.(t.id) ?? pickArtwork(t.artwork, 300),
  });
  const left = Math.max(0, p.duration - p.position);
  return {
    current: p.track ? song(p.track) : null,
    playingUntil: p.playing && p.track ? Math.round(now + left * 1000 + GRACE_MS) : 0,
    recents: p.history.filter((t) => t.id !== p.track?.id).slice(0, RECENTS).map(song),
  };
}

/**
 * Whether the widgets need the new snapshot. The end time alone moves with every seek, so it only counts once the shown one is
 * about to run out (repeat one, a seek back) or is far too late.
 */
export function needsUpdate(shown: WidgetSnapshot | undefined, next: WidgetSnapshot, now: number): boolean {
  if (!shown) return true;
  const songs = (s: WidgetSnapshot) => JSON.stringify([s.current, s.recents]);
  if (songs(shown) !== songs(next) || !!shown.playingUntil !== !!next.playingUntil) return true;
  if (!next.playingUntil) return false;
  return shown.playingUntil - now < GRACE_MS / 2 || shown.playingUntil - next.playingUntil > 5 * GRACE_MS;
}
