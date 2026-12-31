import type { Track } from '../youtube/models';
import { addPlace, jumpBackIn, parseSource, placeOf, type SavedPlace } from './places';

const track = (id: string, artwork = [{ url: `${id}-small` }, { url: `${id}-big` }]): Track => ({ kind: 'track', id, title: id, artists: [{ name: 'A' }], artwork });

describe('placeOf', () => {
  it('ignores sources that are not an album or playlist', () => {
    for (const s of [undefined, 'liked', 'home-quick', 'local:1', 'artist:UC', 'album:']) expect(placeOf(s, 'x', [track('a')], 1)).toBeUndefined();
  });
  it('album: takes cover and artist from its first song', () => {
    expect(placeOf('album:M1', 'Parachutes', [track('a')], 5)).toMatchObject({ item: { kind: 'album', id: 'M1', title: 'Parachutes', artists: [{ name: 'A' }] }, at: 5 });
  });
  it('playlist: keeps one picture of up to four songs', () => {
    const p = placeOf('playlist:PL:1', 'Road trip', [track('x', []), ...['a', 'b', 'c', 'd', 'e'].map((i) => track(i))], 5)!;
    expect(p.item).toMatchObject({ kind: 'playlist', id: 'PL:1', title: 'Road trip' });
    expect(p.covers).toEqual(['a', 'b', 'c', 'd'].map((i) => [{ url: `${i}-big` }]));
  });
  it('needs a name unless the item is known', () => {
    expect(placeOf('playlist:P', undefined, [track('a')], 1)).toBeUndefined();
    const known = { kind: 'playlist' as const, id: 'P', title: 'Known', artwork: [{ url: 'u' }] };
    expect(placeOf('playlist:P', undefined, [], 1, known)).toEqual({ item: known, at: 1 });
  });
});

it('addPlace replaces and keeps the newest', () => {
  const at = (n: number) => ({ at: n }) as SavedPlace;
  expect(Object.keys(addPlace({ a: at(1), b: at(2) }, 'c', at(3), 2))).toEqual(['c', 'b']);
  expect(addPlace({ a: at(1) }, 'a', at(9))).toEqual({ a: at(9) });
});

it('parseSource splits at the first colon', () => {
  expect(parseSource('playlist:a:b')).toEqual({ kind: 'playlist', id: 'a:b' });
  expect(parseSource('liked')).toBeUndefined();
});

describe('jumpBackIn', () => {
  const key = (s: string) => s;
  it('newest first, unknown places dropped, then Listen again without repeats', () => {
    const last = { 'album:1': 10, 'playlist:2': 30, 'local:3': 20, 'playlist:gone': 40, 'home-quick': 99, liked: 98, 'artist:UC': 97 };
    expect(jumpBackIn(last, (s) => (s.endsWith('gone') ? undefined : s), ['album:1', 'album:9'], key)).toEqual(['playlist:2', 'local:3', 'album:1', 'album:9']);
  });
  it('caps', () => expect(jumpBackIn({}, key, ['a', 'b', 'c'], key, 2)).toEqual(['a', 'b']));
});
