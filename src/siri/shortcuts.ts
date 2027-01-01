import type { Track } from '../youtube/models';

/**
 * The three actions Sangeet offers in the Shortcuts app (modules/siri-media/plugin/SangeetShortcuts.swift), also behind the
 * Home Screen widgets' buttons (modules/home-widgets), which add `pause`. They run in the
 * background, often on a cold start and with the phone locked, for example from "When CarPlay connects". No native imports,
 * so it is unit-tested; `handler.ts` connects it.
 */
export type ShortcutDeps = {
  /** Playing, or already loading a song. */
  isPlaying(): boolean;
  isOffline(): boolean;
  /** Continues the current queue, or the one saved at the last run. False when there is none. */
  resume(): Promise<boolean>;
  /** Only from the Home Screen widgets. */
  pause(): Promise<void>;
  liked(): Track[];
  /** Songs that play without a connection. */
  saved(): Track[];
  quickPicks(): Promise<Track[]>;
  /** A song this phone has seen, with its artwork. */
  known(id: string): Track | undefined;
  play(tracks: Track[], source: { name?: string; shuffle: boolean }): Promise<void>;
  /** Resolves true once a song is heard, false when it takes too long. */
  started(): Promise<boolean>;
};

/** Shown by Shortcuts in words (SangeetShortcutError in the Swift file). */
export type ShortcutError = 'empty' | 'offline' | 'failed';
export const SHORTCUT_KINDS = ['resume', 'pause', 'shuffleLiked', 'playSong'] as const;
export type ShortcutKind = (typeof SHORTCUT_KINDS)[number];
export const isShortcut = (kind: string): kind is ShortcutKind => (SHORTCUT_KINDS as readonly string[]).includes(kind);

type Body = { id?: string; title?: string; artist?: string };

export function createShortcuts(d: ShortcutDeps) {
  const running = new Map<string, Promise<ShortcutError | undefined>>();

  /** Liked songs, or the saved ones; offline only what plays without a connection. Undefined when there is nothing. */
  const mix = (): { tracks: Track[]; name: string } | undefined => {
    const saved = d.saved();
    const ids = new Set(saved.map((t) => t.id));
    const liked = d.isOffline() ? d.liked().filter((t) => ids.has(t.id)) : d.liked();
    if (liked.length) return { tracks: liked, name: 'Liked Songs' };
    return saved.length ? { tracks: saved, name: 'Downloads' } : undefined;
  };

  const shuffle = async (): Promise<ShortcutError | undefined> => {
    const m = mix();
    if (!m) return d.isOffline() ? 'offline' : 'empty';
    await d.play(m.tracks, { name: m.name, shuffle: true });
  };

  const run = async (kind: ShortcutKind, body: Body): Promise<ShortcutError | undefined> => {
    if (kind === 'resume') {
      if (d.isPlaying() || (await d.resume())) return;
      const nothing = await shuffle();
      if (nothing !== 'empty') return nothing;
      const picks = await d.quickPicks();
      if (!picks.length) return 'empty';
      return void (await d.play(picks, { name: 'Quick picks', shuffle: false }));
    }
    if (kind === 'shuffleLiked') return shuffle();
    if (!body.id) return 'failed';
    // In a car some music is better than none: offline, a song that is not saved gives way to the saved ones.
    if (d.isOffline() && !d.saved().some((t) => t.id === body.id)) return (await shuffle()) && 'offline';
    const track: Track = d.known(body.id) ?? {
      kind: 'track',
      id: body.id,
      title: body.title || 'Song',
      artists: body.artist ? [{ name: body.artist }] : [],
      artwork: [{ url: `https://i.ytimg.com/vi/${body.id}/hqdefault.jpg`, width: 480, height: 360 }],
    };
    await d.play([track], { shuffle: false }); // the queue goes on with similar songs by itself
  };

  /** `{}` when music is playing, else `{"error": ...}`. The same action asked twice at once (automation and Siri) runs once. */
  return async (kind: ShortcutKind, payload: string): Promise<string> => {
    if (kind === 'pause') {
      await d.pause();
      return '{}';
    }
    const key = `${kind} ${payload}`;
    let job = running.get(key);
    if (!job) {
      job = run(kind, JSON.parse(payload) as Body)
        .then(async (error) => error ?? ((await d.started()) ? undefined : d.isOffline() ? 'offline' : 'failed'))
        .finally(() => running.delete(key));
      running.set(key, job);
    }
    const error = await job;
    return JSON.stringify(error ? { error } : {});
  };
}
