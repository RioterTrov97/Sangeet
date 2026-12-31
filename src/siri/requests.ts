import type { Track } from '../youtube/models';

/**
 * Siri on iOS 27 (App Intents, modules/siri-media/plugin/SangeetAudioIntents.swift) first searches for songs, then plays the
 * one it picked. No native imports, so it is unit-tested; `index.ts` connects it.
 */
export type SiriSong = { id: string; title: string; artist: string; album?: string };

export type SiriRequestDeps = {
  search(query: string): Promise<Track[]>;
  offlineSongs(query: string): Track[];
  isOffline(): boolean;
  /** "Play some music": what the user likes, best first. */
  favourites(): Track[];
  play(track: Track, mode: 'replace' | 'next' | 'later'): Promise<void>;
};

export const MAX_SONGS = 10;

const toSong = (t: Track): SiriSong => ({ id: t.id, title: t.title, artist: t.artists.map((a) => a.name).join(', '), album: t.album?.name });

export function createSiriRequests(d: SiriRequestDeps) {
  /** Songs Siri was offered, with their artwork and album. */
  const offered = new Map<string, Track>();

  const find = async (query?: string): Promise<Track[]> => {
    const q = query?.trim();
    if (!q) return d.favourites();
    return d.isOffline() ? d.offlineSongs(q) : d.search(q);
  };

  /** The JSON answer for Siri; throws when it could not be done. */
  return async (kind: string, payload: string): Promise<string> => {
    const body = JSON.parse(payload) as { query?: string; id?: string; title?: string; artist?: string; queue?: 'next' | 'tail' };
    if (kind === 'search') {
      const tracks = (await find(body.query)).slice(0, MAX_SONGS);
      tracks.forEach((t) => offered.set(t.id, t));
      return JSON.stringify(tracks.map(toSong));
    }
    if (kind === 'play' && body.id) {
      const track = offered.get(body.id) ?? { kind: 'track', id: body.id, title: body.title ?? 'Song', artists: body.artist ? [{ name: body.artist }] : [], artwork: [] };
      await d.play(track, body.queue === 'next' ? 'next' : body.queue === 'tail' ? 'later' : 'replace');
      return '{}';
    }
    throw new Error(`unknown request ${kind}`);
  };
}
