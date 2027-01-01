import type { Track } from '../youtube/models';
import { buildSnapshot, needsUpdate, type WidgetInput } from './snapshot';

const track = (id: string): Track => ({ kind: 'track', id, title: `Song ${id}`, artists: [{ name: 'One' }, { name: 'Two' }], artwork: [{ url: `https://img/${id}`, width: 300, height: 300 }] });
const NOW = 1_000_000;
const input = (p: Partial<WidgetInput> = {}): WidgetInput => ({ track: track('a'), playing: true, position: 40, duration: 100, history: ['a', 'b', 'c', 'd', 'e', 'f'].map(track), ...p });

test('shows the current song and four other recent songs', () => {
  const s = buildSnapshot(input(), NOW);
  expect(s.current).toMatchObject({ id: 'a', title: 'Song a', artist: 'One, Two' });
  expect(s.recents.map((r) => r.id)).toEqual(['b', 'c', 'd', 'e']);
});

test('playing ends by itself after the song', () => {
  expect(buildSnapshot(input(), NOW).playingUntil).toBe(NOW + 60_000 + 60_000);
  expect(buildSnapshot(input({ playing: false }), NOW).playingUntil).toBe(0);
  expect(buildSnapshot(input({ track: undefined }), NOW)).toMatchObject({ current: null, playingUntil: 0 });
});

test('prefers the cover saved with a download', () => {
  const s = buildSnapshot(input({ savedArt: (id) => (id === 'b' ? 'file:///b.jpg' : undefined) }), NOW);
  expect(s.recents[0].artwork).toBe('file:///b.jpg');
  expect(s.recents[1].artwork).toContain('https://img/c');
});

test('updates for a new song, play and pause, not for normal progress', () => {
  const shown = buildSnapshot(input(), NOW);
  expect(needsUpdate(undefined, shown, NOW)).toBe(true);
  expect(needsUpdate(shown, buildSnapshot(input({ position: 50 }), NOW + 10_000), NOW + 10_000)).toBe(false);
  expect(needsUpdate(shown, buildSnapshot(input({ playing: false }), NOW), NOW)).toBe(true);
  expect(needsUpdate(shown, buildSnapshot(input({ track: track('b') }), NOW), NOW)).toBe(true);
});

test('updates when the same song starts over', () => {
  const shown = buildSnapshot(input(), NOW);
  const later = NOW + 95_000;
  expect(needsUpdate(shown, buildSnapshot(input({ position: 5 }), later), later)).toBe(true);
});
