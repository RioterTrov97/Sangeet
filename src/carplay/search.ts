import type { Track } from '../youtube/models';
import { pickArtwork } from '../youtube/mappers/common';
import { SIRI_TIP } from './templates';

/**
 * Keyboard search in CarPlay (iOS 27+): answers what is typed in the car with song rows. No React and no native imports,
 * so the timing rules are unit-tested; `index.ts` connects it to modules/carplay-search. Separate from the phone's
 * search screen: only the recent searches are shared.
 */
export type CarSearchRow = { id: string; title: string; subtitle?: string; image?: string };

export type CarSearchDeps = {
  /** Answers the native query `id`. Late answers are ignored natively. */
  resolve(id: string, rows: CarSearchRow[]): void;
  /** The car may leave its "working" state for the tapped row. */
  finishSelect(id: string): void;
  search(query: string): Promise<Track[]>;
  /** Songs that play without a connection. */
  offlineSongs(): Track[];
  isOffline(): boolean;
  recent(): string[];
  /** Siri works in this build: with no recent searches yet, the empty screen shows the tip. */
  siri?: boolean;
  remember(query: string): void;
  play(track: Track): Promise<void>;
  showNowPlaying(): void;
  /** Opens a full list of results (the keyboard's Search key). */
  showResults(query: string, tracks: Track[]): void;
  warn(message: string): void;
};

export const DEBOUNCE_MS = 350;
/** Shorter than the native answer limit (12 s), so the driver sees why nothing came. */
export const SEARCH_TIMEOUT_MS = 9000;
export const MAX_RESULTS = 12;

const info = (title: string, subtitle?: string): CarSearchRow => ({ id: '', title, subtitle, image: 'info.circle' });
const songRow = (t: Track): CarSearchRow => ({ id: `song:${t.id}`, title: t.title, subtitle: t.artists.map((a) => a.name).join(', '), image: pickArtwork(t.artwork, 300) ?? 'music.note' });

const clean = (q: string) => q.trim().replace(/\s+/g, ' ');

/** Songs whose title, artists or album hold every typed word. */
export function matchSongs(query: string, songs: Track[]): Track[] {
  const words = clean(query).toLowerCase().split(' ');
  const seen = new Set<string>();
  return songs.filter((t) => {
    const text = `${t.title} ${t.artists.map((a) => a.name).join(' ')} ${t.album?.name ?? ''}`.toLowerCase();
    return words.every((w) => text.includes(w)) && !seen.has(t.id) && !!seen.add(t.id);
  });
}

export function createCarSearch(d: CarSearchDeps) {
  let generation = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  /** The newest finished search. */
  let last: { query: string; tracks: Track[] } | undefined;
  let running: { query: string; result: Promise<Track[]> } | undefined;

  const find = (query: string): Promise<Track[]> => {
    if (last?.query === query) return Promise.resolve(last.tracks);
    if (running?.query === query) return running.result;
    let limit: ReturnType<typeof setTimeout>;
    const result = d.isOffline()
      ? Promise.resolve(matchSongs(query, d.offlineSongs()))
      : Promise.race([
          d.search(query),
          new Promise<never>((_, reject) => {
            limit = setTimeout(() => reject(new Error('timeout')), SEARCH_TIMEOUT_MS);
          }),
        ]).finally(() => clearTimeout(limit));
    const mine = { query, result };
    running = mine;
    return result.finally(() => {
      if (running === mine) running = undefined;
    });
  };

  const keep = (query: string, tracks: Track[]) => {
    // Offline matches and empty answers are not kept: the same words may find more a moment later.
    if (tracks.length && !d.isOffline()) last = { query, tracks };
  };

  let rows = new Map<string, Track>();

  return {
    onQuery(id: string, text: string): void {
      const mine = ++generation;
      clearTimeout(timer);
      const query = clean(text);
      if (!query) {
        const recent = d.recent().slice(0, MAX_RESULTS).map((q) => ({ id: `recent:${q}`, title: q, subtitle: 'Recent search', image: 'clock' }));
        return d.resolve(id, recent.length || !d.siri ? recent : [info(SIRI_TIP)]);
      }
      timer = setTimeout(() => {
        find(query).then(
          (tracks) => {
            keep(query, tracks);
            if (mine !== generation) return; // typed on: the native side already closed this query
            const top = tracks.slice(0, MAX_RESULTS);
            rows = new Map(top.map((t) => [t.id, t]));
            const offline = d.isOffline();
            d.resolve(id, top.length ? top.map(songRow) : [offline ? info("You're offline", 'No saved song matches') : info('No songs found', 'Try other words')]);
          },
          (e) => {
            d.warn(`search failed: ${e instanceof Error ? e.message : String(e)}`);
            if (mine === generation) d.resolve(id, [info("Couldn't search", 'Check the connection and try again')]);
          },
        );
      }, DEBOUNCE_MS);
    },

    async onSelect(id: string, row: string): Promise<void> {
      try {
        let track: Track | undefined;
        if (row.startsWith('recent:')) {
          const query = row.slice(7);
          track = (await find(query))[0];
          if (track) d.remember(query);
        } else {
          track = rows.get(row.slice(5));
          if (track && last) d.remember(last.query);
        }
        if (!track) return;
        await d.play(track);
        d.showNowPlaying();
      } catch (e) {
        d.warn(`play failed: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        d.finishSelect(id);
      }
    },

    async onSubmit(text: string): Promise<void> {
      const query = clean(text);
      if (!query) return;
      d.remember(query);
      const tracks = await find(query).catch((e) => {
        d.warn(`search failed: ${e instanceof Error ? e.message : String(e)}`);
        return [] as Track[];
      });
      keep(query, tracks);
      d.showResults(query, tracks);
    },

    /** Tracks behind the context `search:<query>` of the results list. */
    find,
  };
}
