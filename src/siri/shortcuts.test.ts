import type { Track } from '../youtube/models';
import { createShortcuts, isShortcut, type ShortcutDeps } from './shortcuts';

const t = (id: string): Track => ({ kind: 'track', id, title: id, artists: [{ name: 'A' }], artwork: [{ url: 'u', width: 1, height: 1 }] });
const setup = (over: Partial<ShortcutDeps> = {}) => {
  const play = jest.fn(async (_t: Track[], _s: { name?: string; shuffle: boolean }) => {});
  const resume = jest.fn(async () => false);
  const pause = jest.fn(async () => {});
  const run = createShortcuts({ isPlaying: () => false, isOffline: () => false, resume, pause, liked: () => [], saved: () => [], quickPicks: async () => [], known: () => undefined, play, started: async () => true, ...over });
  return { run: async (kind: Parameters<typeof run>[0], body: object = {}) => JSON.parse(await run(kind, JSON.stringify(body))), play, resume, pause };
};
const played = (play: jest.Mock) => play.mock.calls.map(([tracks, how]) => [tracks.map((x: Track) => x.id), how]);

describe('Shortcuts actions', () => {
  it('knows its own requests from Siri\'s', () => {
    expect(['resume', 'shuffleLiked', 'playSong', 'search', 'play'].filter(isShortcut)).toEqual(['resume', 'shuffleLiked', 'playSong']);
  });

  it('Resume continues the queue, and leaves music that already plays alone', async () => {
    const saved = setup({ resume: async () => true });
    expect(await saved.run('resume')).toEqual({});
    expect(saved.play).not.toHaveBeenCalled();
    const playing = setup({ isPlaying: () => true });
    expect(await playing.run('resume')).toEqual({});
    expect(playing.resume).not.toHaveBeenCalled();
  });

  it('Pause answers at once, without waiting for music', async () => {
    const s = setup({ started: async () => false });
    expect(await s.run('pause')).toEqual({});
    expect(s.pause).toHaveBeenCalled();
    expect(s.play).not.toHaveBeenCalled();
  });

  it('Resume without a queue shuffles liked songs, else downloads, else plays Quick picks', async () => {
    const liked = setup({ liked: () => [t('l')], saved: () => [t('d')] });
    await liked.run('resume');
    expect(played(liked.play)).toEqual([[['l'], { name: 'Liked Songs', shuffle: true }]]);
    const downloads = setup({ saved: () => [t('d')] });
    await downloads.run('resume');
    expect(played(downloads.play)).toEqual([[['d'], { name: 'Downloads', shuffle: true }]]);
    const picks = setup({ quickPicks: async () => [t('q')] });
    await picks.run('resume');
    expect(played(picks.play)).toEqual([[['q'], { name: 'Quick picks', shuffle: false }]]);
    expect(await setup().run('resume')).toEqual({ error: 'empty' });
  });

  it('Shuffle Liked Songs offline keeps to saved songs', async () => {
    const s = setup({ isOffline: () => true, liked: () => [t('a'), t('b')], saved: () => [t('b'), t('c')] });
    await s.run('shuffleLiked');
    expect(played(s.play)).toEqual([[['b'], { name: 'Liked Songs', shuffle: true }]]);
    expect(await setup({ isOffline: () => true, liked: () => [t('a')] }).run('shuffleLiked')).toEqual({ error: 'offline' });
    expect(await setup().run('shuffleLiked')).toEqual({ error: 'empty' });
  });

  it('Play Song works from the saved id alone, long after it was picked', async () => {
    const s = setup();
    expect(await s.run('playSong', { id: 'v1', title: 'Yellow', artist: 'Coldplay' })).toEqual({});
    expect(s.play).toHaveBeenCalledWith([expect.objectContaining({ id: 'v1', title: 'Yellow', artists: [{ name: 'Coldplay' }], artwork: [expect.objectContaining({ url: expect.stringContaining('/v1/') })] })], { shuffle: false });
    const known = setup({ known: t });
    await known.run('playSong', { id: 'v1', title: 'x' });
    expect(known.play).toHaveBeenCalledWith([t('v1')], { shuffle: false });
    expect(await s.run('playSong')).toEqual({ error: 'failed' });
  });

  it('Play Song offline plays the song when it is saved, else other saved songs', async () => {
    const s = setup({ isOffline: () => true, saved: () => [t('v1'), t('v2')], known: t });
    await s.run('playSong', { id: 'v2' });
    await s.run('playSong', { id: 'other' });
    expect(played(s.play)).toEqual([[['v2'], { shuffle: false }], [['v1', 'v2'], { name: 'Downloads', shuffle: true }]]);
    expect(await setup({ isOffline: () => true }).run('playSong', { id: 'x' })).toEqual({ error: 'offline' });
  });

  it('runs the same action once when it is asked twice at once, and reports silence', async () => {
    const s = setup({ liked: () => [t('l')] });
    await Promise.all([s.run('resume'), s.run('resume')]);
    expect(s.play).toHaveBeenCalledTimes(1);
    await s.run('resume');
    expect(s.play).toHaveBeenCalledTimes(2);
    expect(await setup({ liked: () => [t('l')], started: async () => false }).run('shuffleLiked')).toEqual({ error: 'failed' });
  });
});
