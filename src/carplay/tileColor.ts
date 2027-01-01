import type { Track } from '../youtube/models';
import { saturation } from '../ui/palette/color';
import type { Palette } from '../ui/palette/derive';

/** The plate behind our white symbols in the song's colour (white on it is >= 4.5:1), or null for a grey cover. */
export function tileColor(p: Pick<Palette, 'accent' | 'vivid'> | undefined): string | null {
  // `vivid` always has some colour, also for a grey cover; the accent is the one that tells.
  return p && saturation(p.accent) >= 0.2 ? p.vivid : null;
}

type Deps = {
  /** Cached, or worked out from the cover. */
  palette: (t: Track) => Promise<Palette | undefined>;
  /** "Match colours to music" in Settings. */
  on: () => boolean;
  /** Recolours the symbols that are shown, in place. null: grey. */
  send: (color: string | null) => Promise<unknown> | undefined;
  failed: (e: unknown) => void;
};

/** CarPlay's symbol tiles follow the playing song: at most one change for each song, once its colour is known. */
export function createTileColor(d: Deps) {
  let key: string | undefined;
  let sent: string | null | undefined;

  const put = (color: string | null) => {
    if (color === sent) return;
    sent = color;
    Promise.resolve()
      .then(() => d.send(color))
      .catch(d.failed);
  };

  return {
    /** Call on every player change; does nothing while the song and the setting are the same. */
    update(track: Track | undefined): void {
      const next = track && d.on() ? track.id : '';
      if (next === key) return;
      key = next;
      if (!track || !next) return put(null);
      d.palette(track)
        .catch(() => undefined)
        .then((p) => key === next && put(tileColor(p)));
    },
    /** A new connection: CarPlay has to be told again. */
    forget(): void {
      key = undefined;
      sent = undefined;
    },
  };
}
