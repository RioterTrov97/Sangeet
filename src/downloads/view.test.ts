import type { Track } from '../youtube/models';
import { downloadsPlayList, downloadsShown, downloadViews, type DownloadsData } from './view';

jest.mock('./manager', () => ({}));

const t = (id: string, artist = 'X'): Track => ({ kind: 'track', id, title: `Song ${id}`, artists: [{ name: artist }], artwork: [] });
const data: DownloadsData = {
  songs: [t('one', 'Coldplay'), t('two'), t('three', 'Coldplay')],
  singles: new Set(['one']),
  groups: [
    { kind: 'playlist', id: 'p', name: 'Road trip', trackIds: ['two', 'three'] },
    { kind: 'album', id: 'a', name: 'Parachutes', trackIds: ['three'] },
    { kind: 'liked', id: 'liked', name: 'Liked Songs', trackIds: ['two'] },
  ],
  auto: [t('auto', 'Coldplay')],
};
const names = (s: ReturnType<typeof downloadsShown>) => ({ groups: s.groups.map((g) => g.id), songs: s.songs.map((x) => x.id), auto: s.auto.map((x) => x.id) });

it('keeps playlist songs inside their playlist, single songs under Songs', () => {
  expect(names(downloadsShown(data, 'all', ''))).toEqual({ groups: ['p', 'a', 'liked'], songs: ['one'], auto: ['auto'] });
  expect(names(downloadsShown(data, 'playlists', ''))).toEqual({ groups: ['p', 'liked'], songs: [], auto: [] });
  expect(names(downloadsShown(data, 'albums', ''))).toEqual({ groups: ['a'], songs: [], auto: [] });
  expect(names(downloadsShown(data, 'auto', ''))).toEqual({ groups: [], songs: [], auto: ['auto'] });
});

it('search finds songs inside playlists and automatically saved ones', () => {
  expect(names(downloadsShown(data, 'all', 'coldplay'))).toEqual({ groups: [], songs: ['one', 'three'], auto: ['auto'] });
  expect(names(downloadsShown(data, 'all', 'road'))).toEqual({ groups: ['p'], songs: [], auto: [] });
  expect(names(downloadsShown(data, 'playlists', 'coldplay')).groups).toEqual(['p']);
});

it('offers only filters that have something', () => {
  expect(downloadViews(data).map((v) => v.key)).toEqual(['all', 'playlists', 'albums', 'songs', 'auto']);
  expect(downloadViews({ ...data, groups: [], auto: [] })).toEqual([]);
});

it('plays what is shown as one list: playlists and albums in order, then single songs, each once', () => {
  const list = (view: Parameters<typeof downloadsShown>[1], q = '') => downloadsPlayList(data, downloadsShown(data, view, q)).map((x) => x.id);
  expect(list('all')).toEqual(['two', 'three', 'one']);
  expect(list('albums')).toEqual(['three']);
  expect(list('auto')).toEqual(['auto']);
  expect(list('all', 'coldplay')).toEqual(['one', 'three']);
  expect(list('all', 'nothing')).toEqual([]);
});
