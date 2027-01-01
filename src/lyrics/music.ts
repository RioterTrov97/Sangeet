import type { LrcLine } from './types';

/** A stretch without singing: the wait before the first words, a break between lines, or the ending. Seconds, song time. */
export type MusicPart = { kind: 'intro' | 'break' | 'outro'; from: number; to: number };
/** What the lyrics views draw: a line, or a music part with its countdown. */
export type LyricRow = LrcLine & { music?: MusicPart };

/** A shorter gap shows nothing, so the countdown does not flash up between lines. */
export const MIN_MUSIC_S = 5;

const NOTES = /^[\s♪♫♬♩🎵🎶*.…·-]*$/u;
const LABEL = /^[([]\s*(instrumental|music|interlude|solo|intro|outro)( break| solo)?\s*[)\]]$/i;
/** A cue that only says "no singing here": empty, notes, or a label such as "(Instrumental)". */
export const isMusicCue = (text: string): boolean => NOTES.test(text) || LABEL.test(text.trim());

/** When the words of a line are probably over. Exact with word end times; otherwise a generous guess from the song's own pace. */
function sungUntil(line: LrcLine, pace: number): number {
  const last = line.words?.[line.words.length - 1];
  if (last) return last.time + (last.dur ?? 1);
  return line.time + Math.max(4, pace * 1.5, line.text.length * 0.1);
}

function medianGap(lines: readonly LrcLine[]): number {
  const gaps = lines.slice(1).map((l, i) => l.time - lines[i].time).sort((a, b) => a - b);
  return gaps[gaps.length >> 1] ?? 0;
}

/**
 * The lines with a row for every music part of at least MIN_MUSIC_S. Breaks come from the source's empty cues or, when it
 * marks none, from a gap much longer than the line needs. Shorter empty cues are dropped: the line before stays lit.
 * `songEnd` (seconds, song time) adds the ending; without it there is none.
 */
export function withMusic(lines: readonly LrcLine[], songEnd?: number): LyricRow[] {
  const sung = lines.filter((l) => !isMusicCue(l.text));
  if (!sung.length) return [...lines];
  const pace = medianGap(sung);
  const rows: LyricRow[] = [];
  const add = (kind: MusicPart['kind'], from: number, to: number) => {
    // The intro is the active row however early the clock is (a video can start before the song does).
    if (to - from >= MIN_MUSIC_S) rows.push({ time: kind === 'intro' ? -Infinity : from, text: '', music: { kind, from, to } });
  };
  add('intro', 0, sung[0].time);
  let cue = lines.indexOf(sung[0]);
  sung.forEach((line, i) => {
    rows.push(line);
    const next = lines[cue + 1];
    const from = next && isMusicCue(next.text) ? next.time : sungUntil(line, pace);
    const following = sung[i + 1];
    if (following) {
      add('break', from, following.time);
      cue = lines.indexOf(following, cue + 1);
    } else if (songEnd) {
      // Some sources put an empty cue at the very end of the song: that marks the end, not where the singing stops.
      add('outro', songEnd - from < MIN_MUSIC_S ? Math.min(from, sungUntil(line, pace)) : from, songEnd);
    }
  });
  return rows;
}

/** Whole seconds left in a music part at `pos`: its full length before it, its last number (1) once it is over. */
export function musicLeft(part: MusicPart, pos: number): number {
  'worklet';
  if (pos >= part.to) return 1;
  const before = pos < part.from && part.kind !== 'intro';
  return Math.ceil(part.to - (before ? part.from : pos));
}

/** How full dot `i` of three is (0..1): they fill one after the other over the part. */
export function musicDot(part: MusicPart, pos: number, i: number): number {
  'worklet';
  const p = (pos - part.from) / Math.max(0.05, part.to - part.from);
  return Math.min(1, Math.max(0, p * 3 - i));
}
