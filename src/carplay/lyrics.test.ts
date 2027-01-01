import type { CarPlayListItem, CarPlayListTemplate } from 'react-native-nitro-player';

import type { Lyrics, LyricsLookup } from '../lyrics/types';
import { createCarLyrics, splitLine, type LyricsSong } from './lyrics';

const lyrics: Lyrics = {
  source: 'x',
  providerId: 'lrclib',
  synced: [[12, 'one'], [16, 'two'], [20, ''], [31, 'three'], [35, 'four'], [39, 'five'], [43, 'six'], [47, 'seven']].map(([time, text]) => ({ time: time as number, text: text as string })),
};
const items = (t: CarPlayListTemplate) => (t.sections?.[0]?.items ?? []) as CarPlayListItem[];
const text = (t: CarPlayListTemplate) => items(t).map((i) => (i.title === '♪' ? i.subtitle : i.title));

function setup(found: Lyrics | null = lyrics) {
  const song: LyricsSong = { trackId: 'a', playing: true, running: true, position: 2, duration: 0, offsetMs: 0 };
  const time = { ms: 0 };
  const answer = { now: (found ? { status: 'ready', lyrics: found } : { status: 'none', lyrics: null }) as LyricsLookup };
  const deps = { now: () => time.ms, song: () => song, load: jest.fn(async () => answer.now), push: jest.fn(), update: jest.fn(), seek: jest.fn(), toggle: jest.fn() };
  const car = createCarLyrics(deps);
  const last = () => deps.update.mock.calls.at(-1)![0] as CarPlayListTemplate;
  /** Time passes with no news from the player. */
  const wait = (ms: number) => {
    for (let t = 0; t < ms; t += 100) {
      time.ms += 100;
      jest.advanceTimersByTime(100);
    }
  };
  const open = async () => {
    car.show();
    await Promise.resolve();
    await Promise.resolve();
  };
  const now = () => items(last()).find((i) => i.playingIndicator)!;
  return { song, answer, deps, car, last, wait, open, now };
}

describe('CarPlay lyrics', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  it('opens at once, then counts down to the first words', async () => {
    const { deps, car, last } = setup();
    car.show();
    expect(deps.push.mock.calls[0][0].emptyTitle).toBe('Looking for lyrics…');
    await Promise.resolve();
    await Promise.resolve();
    expect(text(last())).toEqual(['Lyrics in 0:10', 'one', 'two', 'Music 0:11', 'three']);
    expect(items(last())[0]).toMatchObject({ trackId: 'a', playingIndicator: 'leading', title: '♪' });
  });

  it('follows the song and redraws only when a row changes', async () => {
    const { song, deps, car, last } = setup();
    car.show();
    await Promise.resolve();
    await Promise.resolve();
    song.position = 16;
    car.tick();
    expect(text(last())).toEqual(['one', 'two', 'Music 0:11', 'three', 'four', 'five']);
    expect(items(last()).map((i) => i.enabled)).toEqual([false, true, true, true, true, true]);
    const calls = deps.update.mock.calls.length;
    song.position = 17;
    car.tick();
    expect(deps.update).toHaveBeenCalledTimes(calls);
    song.position = 25;
    car.tick();
    expect(text(last())[1]).toBe('Music 0:06');
  });

  it('shows a finished music part without a time', async () => {
    const { song, car, last, open } = setup();
    await open();
    song.position = 12;
    car.tick();
    expect(text(last()).slice(0, 2)).toEqual(['Music', 'one']);
    song.position = 31;
    car.tick();
    expect(text(last()).slice(0, 2)).toEqual(['Music', 'three']);
  });

  it('changes the line between two reports of the player', async () => {
    const { song, car, wait, open, now } = setup();
    song.position = 15;
    await open();
    wait(700);
    expect(now().title).toBe('one');
    wait(300);
    expect(now().title).toBe('two');
    // A report a little behind does not step back; a seek does, at once.
    song.position = 15.8;
    car.tick();
    expect(now().title).toBe('two');
    song.position = 13;
    car.tick();
    expect(now().title).toBe('one');
  });

  it('opens on the right line when the last report is old', async () => {
    const { song, car, wait, open, now } = setup();
    song.position = 15;
    car.tick();
    wait(900);
    await open();
    expect(now().title).toBe('two');
  });

  it('stands still while paused or loading, and has no timer then', async () => {
    const { song, car, deps, wait, open, now } = setup();
    song.position = 15;
    await open();
    wait(400);
    song.running = false; // still `playing` for the Pause button
    car.tick();
    expect(jest.getTimerCount()).toBe(0);
    const calls = deps.update.mock.calls.length;
    wait(5000);
    car.tick();
    expect(deps.update).toHaveBeenCalledTimes(calls);
    expect(now().title).toBe('one');
    song.running = true;
    car.tick();
    wait(600);
    expect(now().title).toBe('two');
    car.close();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('does not run ahead of a stream that stalled', async () => {
    const { song, wait, open, now } = setup();
    song.position = 14.3;
    await open();
    wait(10000);
    expect(now().title).toBe('one');
  });

  it('sends one update for each second of a countdown', async () => {
    const { deps, wait, open } = setup();
    await open();
    const calls = deps.update.mock.calls.length;
    wait(1000);
    expect(deps.update).toHaveBeenCalledTimes(calls + 1);
  });

  it('looks the next song up and forgets the last one', async () => {
    const { song, deps, car, last } = setup();
    car.show();
    await Promise.resolve();
    song.trackId = 'b';
    car.tick();
    expect(last().emptyTitle).toBe('Looking for lyrics…');
    expect(deps.load).toHaveBeenCalledTimes(2);
  });

  it('says so when there are none, and lists untimed ones', async () => {
    const none = setup(null);
    none.car.show();
    await Promise.resolve();
    await Promise.resolve();
    expect(none.last().emptyTitle).toBe('No lyrics for this song');
    const plain = setup({ source: 'x', providerId: 'lrclib', plain: 'one\n\ntwo' });
    plain.car.show();
    await Promise.resolve();
    await Promise.resolve();
    expect(text(plain.last())).toEqual(['one', 'two']);
  });

  it('says when they could not be looked up, and asks again on opening and when the connection is back', async () => {
    const { answer, deps, car, last, open } = setup();
    const settle = async () => {
      for (let i = 0; i < 4; i++) await Promise.resolve();
    };
    answer.now = { status: 'failed', lyrics: null };
    await open();
    expect(last().emptyTitle).toBe("Couldn't check for lyrics");
    car.show();
    await settle();
    expect(deps.load).toHaveBeenCalledTimes(2);
    answer.now = { status: 'ready', lyrics };
    car.retry();
    await settle();
    expect(deps.load).toHaveBeenCalledTimes(3);
    expect(text(last())).toContain('one');
    car.retry();
    expect(deps.load).toHaveBeenCalledTimes(3);
  });

  it('seeks in player time, pauses, and stops with the car', async () => {
    const { song, deps, car } = setup();
    song.offsetMs = 500;
    car.show();
    expect(car.select('lyrics:seek:16')).toBe(true);
    expect(deps.seek).toHaveBeenCalledWith(15.5);
    car.select('lyrics:toggle');
    expect(deps.toggle).toHaveBeenCalled();
    expect(car.select('track:liked:x')).toBe(false);
    car.close();
    await Promise.resolve();
    await Promise.resolve();
    expect(deps.update).not.toHaveBeenCalled();
  });

  it('splits a long line near its middle', () => {
    expect(splitLine('short')).toEqual(['short']);
    expect(splitLine('Leave it on, leave it on for me, I am only a mile away')).toEqual(['Leave it on, leave it on for', 'me, I am only a mile away']);
    expect(splitLine('あ'.repeat(50))).toEqual(['あ'.repeat(50)]);
  });
});
