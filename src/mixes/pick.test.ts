import type { Track } from '../youtube/models';
import { fitToLength, likedNotLately, listenedText, partTitle, shuffled } from './pick';

const t = (id: string, durationSec?: number): Track => ({ kind: 'track', id, title: id, artists: [], artwork: [], durationSec });
const total = (l: Track[]) => l.reduce((n, x) => n + x.durationSec!, 0);

it('fills the time without a long gap or a long overrun', () => {
  const pool = Array.from({ length: 60 }, (_, i) => t(`s${i}`, 150 + ((i * 37) % 130)));
  for (const min of [15, 30, 45, 60]) {
    const mix = fitToLength(shuffled(pool, min), min * 60);
    expect(Math.abs(total(mix) - min * 60)).toBeLessThan(75);
    expect(new Set(mix.map((x) => x.id)).size).toBe(mix.length);
  }
});

it('skips songs with no length and very long ones', () => {
  expect(fitToLength([t('none'), t('podcast', 4000), t('ok', 200)], 900).map((x) => x.id)).toEqual(['ok']);
});

it('orders the same way for the same seed only', () => {
  const l = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((x) => t(x));
  expect(shuffled(l, 1)).toEqual(shuffled([...l].reverse(), 1));
  expect(shuffled(l, 1)).not.toEqual(shuffled(l, 2));
});

it('liked, not lately: never played first, recent ones left out', () => {
  const l = ['a', 'b', 'c'].map((x) => t(x));
  const out = likedNotLately(l, new Set(['a']), new Set(['a', 'b']), 10).map((x) => x.id);
  expect(out).toEqual(['c', 'b']);
});

it('names', () => {
  expect(partTitle(1, false)).toBe('Weekday mornings');
  expect(partTitle(3, true)).toBe('Weekend evenings');
  expect([35 * 60, 250 * 60, 3600 * 212.4].map(listenedText)).toEqual(['35 min', '4 hr 10 min', '212 hr']);
});
