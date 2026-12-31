import type { Mood } from '../youtube/api';
import type { Playlist, Shelf, Track } from '../youtube/models';
import { contrast } from '../ui/palette/color';
import { genreTiles, MOOD_TITLES, moodBlocks, moodChips, moodLook, moodSongs, songArtists } from './discover';

const tile = (title: string, params: string | undefined = title): Mood => ({ title, color: '', params }) as Mood;
const titles = (l: Mood[]) => l.map((m) => m.title);
const track = (id: string): Track => ({ kind: 'track', id, title: id, artists: [], artwork: [] });
const tracks = (n: number, p = 't') => Array.from({ length: n }, (_, i) => track(`${p}${i}`));
const list = (id: string): Playlist => ({ kind: 'playlist', id, title: id, artwork: [] });
const shelf = (...ids: string[]): Shelf => ({ title: 's', items: ids.map(list) });

describe('moodChips', () => {
  const all = ['Pop', 'Focus', 'Sad', 'Chill', 'Party', 'Workout', 'Romance', 'Bollywood & Indian', 'K-Pop'].map((t) => tile(t));
  it('fixed order, only what the page has', () => expect(titles(moodChips(all))).toEqual(['Chill', 'Workout', 'Party', 'Focus', 'Romance', 'Sad']));
  it('puts the region genre after Focus', () => {
    expect(titles(moodChips(all, 'IN')).slice(3, 6)).toEqual(['Focus', 'Bollywood & Indian', 'Romance']);
    expect(titles(moodChips(all, 'US'))).toEqual(titles(moodChips(all)));
  });
  it('skips tiles that cannot be opened', () => expect(moodChips([{ ...tile('Chill'), params: undefined } as Mood])).toEqual([]));
});

describe('moodSongs', () => {
  it('uses songs of the page itself without a request', async () => {
    const load = jest.fn();
    expect(await moodSongs([{ title: 's', items: [...tracks(5), list('a')] }], load)).toHaveLength(5);
    expect(load).not.toHaveBeenCalled();
  });
  it('falls through empty and failing playlists', async () => {
    const load = jest.fn(async (id: string) => {
      if (id === 'a') throw new Error('gone');
      return id === 'b' ? tracks(1) : tracks(9, 'c');
    });
    expect((await moodSongs([shelf('a', 'b', 'c')], load))[0].id).toBe('c0');
    expect(load).toHaveBeenCalledTimes(3);
  });
  it('gives up after three, keeping the best it found', async () => {
    const load = jest.fn(async (id: string) => tracks(id === 'b' ? 2 : 0));
    expect(await moodSongs([shelf('a', 'b', 'c', 'd')], load)).toHaveLength(2);
    expect(load).toHaveBeenCalledTimes(3);
  });
  it('throws only when nothing loaded', async () => {
    await expect(moodSongs([shelf('a')], () => Promise.reject(new Error('x')))).rejects.toThrow('x');
    expect(await moodSongs([], jest.fn())).toEqual([]);
  });
});

describe('mood pages', () => {
  const kinds = (style: 'tiles' | 'list' | 'pages', n = 3) => moodBlocks(style, Array.from({ length: n }, (_, i) => shelf(`p${i}`))).map((b) => (b.kind === 'shelf' ? b.style : b.kind));
  it('songs follow the play card, the rest changes with the mood', () => {
    expect(kinds('tiles')).toEqual(['hero', 'songs', 'large', 'artists', 'grid', 'row']);
    expect(kinds('list')).toEqual(['hero', 'songs', 'grid', 'artists', 'large', 'row']);
    expect(kinds('pages')).toEqual(['hero', 'songs', 'artists', 'large', 'grid', 'row']);
    expect(kinds('list', 0)).toEqual(['hero', 'songs', 'artists']);
  });
  it('drops shelves of songs: they lead the page already', () => expect(moodBlocks('list', [{ title: 's', items: tracks(3) }])).toHaveLength(3));
  it('every mood button has its own colour, readable under white text', () => {
    const colors = MOOD_TITLES.map((t) => moodLook(t).color!);
    expect(new Set(colors).size).toBe(MOOD_TITLES.length);
    for (const c of colors) expect(contrast('#ffffff', c)).toBeGreaterThanOrEqual(4.5);
    expect(moodLook('K-Pop')).toEqual({ line: 'The best of K-Pop', songs: 'pages' });
  });
  it('artists of the songs, once each, those with a page only', () => {
    const by = (id: string | undefined, n: string): Track => ({ ...track(n), artists: [{ id, name: `A${id}` }] });
    expect(songArtists([by('1', 'a'), by(undefined, 'b'), by('2', 'c'), by('1', 'd')]).map((a) => a.id)).toEqual(['1', '2']);
  });
});

it('genreTiles: the region first, then well-known genres, no moods', () => {
  const all = ['Chill', 'Rock', 'Pop', 'Bollywood & Indian', 'Jazz', 'Folk'].map((t) => tile(t));
  expect(titles(genreTiles(all, 'IN'))).toEqual(['Bollywood & Indian', 'Pop', 'Rock', 'Jazz']);
  expect(titles(genreTiles(all, 'AU', 2))).toEqual(['Pop', 'Rock']);
});
