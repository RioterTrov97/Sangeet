import type { CarPlayListItem, CarPlayListTemplate } from 'react-native-nitro-player';

import { findActive, LOOKAHEAD_MS } from '../lyrics/clockMath';
import { musicLeft, withMusic, type LyricRow, type MusicPart } from '../lyrics/music';
import type { Lyrics, LyricsLookup } from '../lyrics/types';
import { MAX_ROWS } from './templates';

/**
 * Lyrics in the car, meant for a passenger: a list over Now Playing with the line before, the current line (with CarPlay's
 * playing bars) and the next ones. CarPlay can't scroll a list for us, so the rows move through it instead. It draws the
 * text itself: a row has one size for its title and a smaller grey one for its subtitle, which the music countdown uses.
 */

/** The Now Playing button (src/player/queue.ts). */
export const LYRICS_BUTTON = 'lyrics';
export const LYRICS_ID = 'lyrics';
const TOGGLE = 'lyrics:toggle';
const SEEK = 'lyrics:seek:';
/** Rows after the current one. */
const AHEAD = 4;
/** iOS 27 cuts a row's title to one line; a longer one continues in the subtitle. */
const LINE_CHARS = 38;

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const LABEL: Record<MusicPart['kind'], string> = { intro: 'Lyrics in', break: 'Music', outro: 'Music to the end' };

/** A long line in two parts, cut at the space nearest its middle. */
export function splitLine(text: string): [string, string?] {
  if (text.length <= LINE_CHARS) return [text];
  const mid = text.length / 2;
  let cut = -1;
  for (let i = text.indexOf(' '); i >= 0; i = text.indexOf(' ', i + 1)) if (cut < 0 || Math.abs(i - mid) < Math.abs(cut - mid)) cut = i;
  return cut > 0 ? [text.slice(0, cut), text.slice(cut + 1)] : [text];
}

export type LyricsView = {
  trackId?: string;
  playing: boolean;
  /** undefined while they are being looked up. */
  lyrics?: Lyrics | null;
  /** They could not be looked up. */
  failed?: boolean;
  rows: LyricRow[];
  /** Song time, seconds. */
  pos: number;
};

function row(r: LyricRow, v: LyricsView, state: 'past' | 'now' | 'next'): CarPlayListItem {
  const music = r.music && (state === 'past' ? LABEL.break : `${LABEL[r.music.kind]} ${clock(musicLeft(r.music, v.pos))}`);
  // A row without a title would leave a blank line above the time.
  const [title, subtitle] = music ? ['♪', music] : splitLine(r.text);
  return {
    id: `${SEEK}${Math.max(0, r.time)}`,
    title,
    subtitle,
    accessory: 'none',
    // CarPlay greys out a row that can't be tapped; that is the only way to dim one.
    enabled: state !== 'past',
    ...(state === 'now' ? { trackId: v.trackId, playingIndicator: 'leading' as const } : {}),
  };
}

export function buildLyrics(v: LyricsView): CarPlayListTemplate {
  const base = {
    type: 'list',
    id: LYRICS_ID,
    // CarPlay can't change the title of a list it shows, so it can't be the song's.
    title: 'Lyrics',
    barButtons: [{ id: TOGGLE, title: v.playing ? 'Pause' : 'Play', image: v.playing ? 'pause.fill' : 'play.fill' }],
  } as const;
  const empty = (emptyTitle: string, emptySubtitle?: string) => ({ ...base, barButtons: [...base.barButtons], sections: [], emptyTitle, emptySubtitle });
  if (!v.trackId) return empty('Nothing is playing');
  if (v.lyrics === undefined) return empty('Looking for lyrics…');
  let items: CarPlayListItem[] = [];
  if (v.rows.length) {
    const now = findActive(v.rows.map((r) => r.time), v.pos);
    const first = Math.max(0, now - 1);
    items = v.rows.slice(first, Math.max(0, now) + AHEAD + 1).map((r, k) => row(r, v, first + k < now ? 'past' : first + k === now ? 'now' : 'next'));
  } else if (v.lyrics?.plain) {
    items = v.lyrics.plain
      .split(/\r?\n/)
      .filter((t) => t.trim())
      .slice(0, MAX_ROWS)
      .map((t, i) => {
        const [title, subtitle] = splitLine(t.trim());
        return { id: `lyrics:plain:${i}`, title, subtitle, accessory: 'none' };
      });
  }
  if (!items.length) return empty(v.failed ? "Couldn't check for lyrics" : 'No lyrics for this song');
  return { ...base, barButtons: [...base.barButtons], sections: [{ items }] };
}

export type LyricsSong = {
  trackId?: string;
  /** What the Pause button shows: also true while the song is loading. */
  playing: boolean;
  /** Sound is coming out, so the clock moves. */
  running: boolean;
  /** The player's clock and length, seconds. */
  position: number;
  duration: number;
  /** What turns the player's clock into song time (the user's sync and the video's shift). */
  offsetMs: number;
};

export type CarLyricsDeps = {
  song: () => LyricsSong;
  /** Lyrics of the playing song. */
  load: () => Promise<LyricsLookup>;
  push: (t: CarPlayListTemplate) => void;
  update: (t: CarPlayListTemplate) => void;
  seek: (sec: number) => void;
  toggle: () => void;
  /** Milliseconds; tests replace it. */
  now?: () => number;
};

/** The player reports its position about once a second; in between the time since the last report is added, at most this much. */
const MAX_AHEAD_S = 1.5;
/** A report this little behind our clock is jitter, not a seek: wait for it instead of stepping a row back. */
const JITTER_S = 0.25;
const TICK_MS = 200;

/** The song's position between two reports of the player. Stands still while the song does. */
function createClock(now: () => number) {
  let id: string | undefined;
  let reported = -1;
  let pos = 0;
  let at = 0;
  let running = false;
  let given = 0;
  return (s: LyricsSong): number => {
    const t = now();
    if (running) pos = Math.min(reported + MAX_AHEAD_S, pos + (t - at) / 1000);
    const sameSong = s.trackId === id;
    if (!sameSong || s.position !== reported) pos = reported = s.position;
    id = s.trackId;
    at = t;
    running = s.running;
    if (sameSong && given > pos && given - pos <= JITTER_S) return given;
    return (given = pos);
  };
}

/** Keeps the lyrics screen in step with the song. `tick` runs on every player change, and on a timer while the song plays; it redraws only when a row changed. */
export function createCarLyrics(deps: CarLyricsDeps) {
  const songClock = createClock(deps.now ?? Date.now);
  let timer: ReturnType<typeof setInterval> | undefined;
  let open = false;
  let shown = '';
  let loadedFor: string | undefined;
  let lyrics: Lyrics | null | undefined;
  let failed = false;
  let rows: LyricRow[] = [];
  let rowsFor = '';

  function setTimer(on: boolean): void {
    if (on === !!timer) return;
    if (!on) clearInterval(timer);
    timer = on ? setInterval(tick, TICK_MS) : undefined;
  }

  function view(): CarPlayListTemplate {
    const s = deps.song();
    const position = songClock(s);
    setTimer(s.running);
    if (s.trackId !== loadedFor) {
      const id = (loadedFor = s.trackId);
      lyrics = undefined;
      failed = false;
      const done = (r?: LyricsLookup) => {
        if (loadedFor !== id) return;
        lyrics = r?.lyrics ?? null;
        failed = !r || r.status === 'failed';
        rowsFor = '';
        tick();
      };
      if (id) deps.load().then(done, () => done());
    }
    const end = s.duration ? Math.round(s.duration + s.offsetMs / 1000) : undefined;
    const key = `${loadedFor}:${end}:${!!lyrics}`;
    if (key !== rowsFor) {
      rowsFor = key;
      rows = lyrics?.synced?.length ? withMusic(lyrics.synced, end) : [];
    }
    return buildLyrics({ trackId: s.trackId, playing: s.playing, lyrics, failed, rows, pos: position + (s.offsetMs + LOOKAHEAD_MS) / 1000 });
  }

  function tick(): void {
    // The clock follows the player while the screen is closed too, so it opens on the right line.
    if (!open) return void songClock(deps.song());
    const t = view();
    const next = JSON.stringify(t);
    if (next === shown) return;
    shown = next;
    deps.update(t);
  }

  /** Looks them up again if that failed before. */
  function again(): void {
    if (failed) loadedFor = undefined;
  }

  return {
    tick,
    /** The connection is back. */
    retry() {
      again();
      tick();
    },
    show() {
      open = true;
      again();
      const t = view();
      shown = JSON.stringify(t);
      deps.push(t);
    },
    /** The car disconnected. */
    close() {
      open = false;
      setTimer(false);
    },
    /** True when `id` was a row or button of this screen. */
    select(id: string): boolean {
      if (!id.startsWith('lyrics:')) return false;
      if (id === TOGGLE) deps.toggle();
      else if (id.startsWith(SEEK)) deps.seek(Math.max(0, Number(id.slice(SEEK.length)) - deps.song().offsetMs / 1000));
      return true;
    },
  };
}
