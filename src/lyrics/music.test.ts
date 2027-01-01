import { isMusicCue, musicDot, musicLeft, withMusic, type MusicPart } from './music';

const l = (time: number, text: string) => ({ time, text });
const parts = (rows: ReturnType<typeof withMusic>) => rows.flatMap((r) => (r.music ? [r.music] : []));

describe('withMusic', () => {
  it('adds the intro, a marked break and the ending', () => {
    const rows = withMusic([l(12, 'a'), l(16, 'b'), l(20, ''), l(31, 'c'), l(35, '♪')], 50);
    expect(rows.map((r) => r.music?.kind ?? r.text)).toEqual(['intro', 'a', 'b', 'break', 'c', 'outro']);
    expect(parts(rows)).toEqual([
      { kind: 'intro', from: 0, to: 12 },
      { kind: 'break', from: 20, to: 31 },
      { kind: 'outro', from: 35, to: 50 },
    ]);
  });
  it('counts down the ending when the only empty cue marks the end of the song', () => {
    const lines = [l(1, 'a'), l(4, 'b'), l(7, 'c'), l(30, '')];
    expect(parts(withMusic(lines, 31))).toEqual([{ kind: 'outro', from: 11.5, to: 31 }]);
    // Words up to the end: still no ending.
    expect(parts(withMusic([l(1, 'a'), l(4, 'b'), l(7, 'c'), l(12, '')], 12))).toEqual([]);
  });
  it('drops short empty cues and shows no short intro', () => {
    expect(withMusic([l(3, 'a'), l(6, ''), l(8, 'b')])).toEqual([l(3, 'a'), l(8, 'b')]);
  });
  it('estimates an unmarked break from the pace of the song', () => {
    const rows = withMusic([l(0, 'a'), l(4, 'b'), l(8, 'c'), l(12, 'd'), l(40, 'e'), l(44, 'f')]);
    expect(parts(rows)).toEqual([{ kind: 'break', from: 18, to: 40 }]);
  });
  it('leaves a slow song alone', () => {
    expect(parts(withMusic([l(0, 'a'), l(10, 'b'), l(20, 'c'), l(31, 'd')]))).toEqual([]);
  });
  it('uses word end times when there are any', () => {
    const a = { time: 0, text: 'a b', words: [{ time: 0, text: 'a ' }, { time: 1, text: 'b', dur: 2 }] };
    expect(parts(withMusic([a, l(10, 'c')]))).toEqual([{ kind: 'break', from: 3, to: 10 }]);
  });
  it('handles repeated cues and lines with the same time', () => {
    const rows = withMusic([l(1, 'x'), l(5, ''), l(6, ''), l(20, 'x'), l(20, 'y')]);
    expect(rows.map((r) => r.music?.kind ?? r.text)).toEqual(['x', 'break', 'x', 'y']);
  });
  it('keeps lyrics without any words as they are', () => {
    expect(withMusic([l(0, '♪')], 100)).toEqual([l(0, '♪')]);
  });
});

it('recognises music cues only', () => {
  for (const t of ['', ' ', '♪ ♪', '(Instrumental)', '[Instrumental Break]', '...']) expect(isMusicCue(t)).toBe(true);
  for (const t of ['Music', 'Instrumental love', '(Oh oh)', 'संगीत']) expect(isMusicCue(t)).toBe(false);
});

describe('countdown', () => {
  const part: MusicPart = { kind: 'break', from: 10, to: 20 };
  it('shows its length before the part, counts down inside it and keeps the last number after', () => {
    expect([5, 10, 13.2, 19.9, 20, 30].map((p) => musicLeft(part, p))).toEqual([10, 10, 7, 1, 1, 1]);
  });
  it('counts an intro from before the song starts', () => {
    expect(musicLeft({ kind: 'intro', from: 0, to: 12 }, -3)).toBe(15);
  });
  it('fills the dots one after the other', () => {
    expect([0, 1, 2].map((i) => musicDot(part, 15, i))).toEqual([1, 0.5, 0]);
  });
});
