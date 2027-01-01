import { readFileSync } from 'fs';
import { join } from 'path';
import { MAX_SUGGESTIONS, mergeCandidates, rankVideoCandidates, suggestVideos, type VideoCandidate } from './match';

const song = { id: 's', title: 'Night Ferry', artists: [{ name: 'Harbour Lights' }], durationSec: 228 };
let n = 0;
const c = (title: string, channel: string, durationSec: number | undefined, extra: Partial<VideoCandidate> = {}): VideoCandidate => ({ id: `v${n++}`, title, channel: { name: channel }, durationSec, views: 40_000, source: 'web', ...extra });
const labels = (list: VideoCandidate[], s: Parameters<typeof suggestVideos>[0] = song) => suggestVideos(s, list).map((x) => x.label);

describe('suggestVideos', () => {
  it('offers live versions, covers and longer cuts, each with an honest label', () => {
    expect(labels([c('Night Ferry (Live at the Pier)', 'Harbour Lights', 302)])).toEqual(['Live']);
    expect(labels([c('Night Ferry - acoustic cover', 'Mina Sol', 211)])).toEqual(['Cover']);
    expect(labels([c('Night Ferry piano', 'Keys', 211)])).toEqual(['Cover']);
    expect(labels([c('Night Ferry lyrics', 'Words', 228)])).toEqual(['Lyric video']);
    expect(labels([c('Night Ferry, full song', 'Tidewater Music', 228, { videoType: 'ugc' })])).toEqual(['Fan upload']);
    expect(labels([c('Night Ferry extended version', 'Harbour Lights', 480)])).toEqual(['Video']);
  });
  it('none of those is ever the automatic video', () => {
    const list = [c('Night Ferry (Live at the Pier)', 'Harbour Lights', 302, { views: 90_000_000, videoType: 'official' }), c('Night Ferry cover', 'Mina Sol', 228, { views: 90_000_000 }), c('Night Ferry extended', 'Harbour Lights', 700, { views: 90_000_000, videoType: 'official' })];
    expect(suggestVideos(song, list)).toHaveLength(3);
    expect(rankVideoCandidates(song, list, { allowLyric: true })).toEqual({ ranked: [], best: undefined });
  });
  it('leaves out unrelated titles, wrong kinds, clips, very long videos and audio-only tracks', () => {
    expect(labels([
      c('Harbour Lights - Sunrise', 'Harbour Lights', 228),
      c('Night Ferry karaoke', 'Sing', 228),
      c('Night Ferry live reaction', 'Reacts', 300),
      c('Night Ferry (slowed + reverb)', 'Edits', 280),
      c('Night Ferry (𝘴𝘭𝘰𝘸𝘦𝘥)', 'Edits', 280),
      c('Night Ferry guitar lesson', 'Teach', 400),
      c('Night Ferry cover', 'Mina Sol', 30),
      c('Night Ferry live', 'Harbour Lights', 3600),
      c('Night Ferry', 'Harbour Lights', 228, { videoType: 'song' }),
    ])).toEqual([]);
  });
  it('the same upload twice shows once, ranked ones first, at most six', () => {
    const twice = suggestVideos(song, [c('Night Ferry live', 'A', 302), c('Night Ferry (Live)', 'B', 303), c('Night Ferry', 'Someone', 230)]);
    expect(twice.map((x) => x.label)).toEqual(['Video', 'Live']);
    expect(suggestVideos(song, Array.from({ length: 9 }, (_, i) => c('Night Ferry cover', `C${i}`, 100 + i * 10)))).toHaveLength(MAX_SUGGESTIONS);
  });
  it('a one-word title needs the artist once the length says nothing', () => {
    const home = { id: 'h', title: 'Home', artists: [{ name: 'Nova' }], durationSec: 200 };
    expect(labels([c('Home tour live', 'Builders', 400)], home)).toEqual([]);
    expect(labels([c('Nova - Home (live)', 'Fest', 400)], home)).toEqual(['Live']);
    expect(labels([c('Home cover', 'Some Singer', 200)], { ...home, durationSec: undefined })).toEqual([]);
  });
  it('a song of unknown length still gets suggestions', () => {
    expect(labels([c('Night Ferry (Live)', 'Harbour Lights', 302), c('Night Ferry cover', 'Mina Sol', undefined)], { ...song, durationSec: undefined })).toEqual(['Live', 'Cover']);
  });
});

it('fixture: suggesting changes no automatic pick and never offers audio-only tracks', () => {
  const fx = JSON.parse(readFileSync(join(__dirname, '__fixtures__', 'videoMatch.json'), 'utf8')) as { songs: { song: typeof song; layers: VideoCandidate[][] }[] };
  for (const s of fx.songs) {
    const pool = mergeCandidates(s.layers.map((l) => l.map((x) => ({ ...x, source: 'web' as const }))));
    const before = rankVideoCandidates(s.song, pool, { allowLyric: true }).best?.id;
    const sugg = suggestVideos(s.song, pool);
    expect(rankVideoCandidates(s.song, pool, { allowLyric: true }).best?.id).toBe(before);
    expect(sugg.every((x) => x.videoType !== 'song')).toBe(true);
    if (process.env.SHOW) console.log(s.song.title, '|', s.song.artists[0]?.name, s.song.durationSec, '\n', sugg.map((x) => `${x.tier} ${x.label} ${x.durationSec} ${x.title} [${x.channel?.name}]`).join('\n '));
  }
});
