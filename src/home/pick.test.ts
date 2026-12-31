import type { Artist } from '../youtube/models';
import { pickGrid, pickLabel } from './pick';

const set = (...ids: string[]) => new Set(ids);
const artist = (id: string): Artist => ({ kind: 'artist', id, name: id, artwork: [] });

it('the button says what it does', () => {
  expect(pickLabel(set(), set())).toBe('Skip for now');
  expect(pickLabel(set(), set('a'))).toBe('Follow 1 artist');
  expect(pickLabel(set('z'), set('z', 'a', 'b'))).toBe('Follow 2 artists');
  expect(pickLabel(set('a'), set('a'))).toBe('Done');
  expect(pickLabel(set('a'), set())).toBe('Save changes');
  expect(pickLabel(set('a'), set('b'))).toBe('Save changes');
});

it('grid: found, followed, popular, each artist once', () => {
  expect(pickGrid([artist('f')], [artist('a')], [artist('a'), artist('p'), artist('f')]).map((a) => a.id)).toEqual(['f', 'a', 'p']);
});
