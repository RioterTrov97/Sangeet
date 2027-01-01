import { readFileSync } from 'fs';
import { join } from 'path';
import { MAX_SUGGESTIONS, mergeCandidates, rankVideoCandidates, suggestVideos, topResults, type VideoCandidate } from './match';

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

describe('titles in another script or spelling', () => {
  const nai = { id: 's', title: 'Nai Malai Tyahi Keti Chahincha', artists: [{ name: 'Prakash Poudel' }], durationSec: 272 };
  const TITLE = 'NAI MALAI ...(आमा तेहि केटि चाहिन्छ ) PRAKASH POUDEL  Nepali SONG OF THE YEAR 2001-CRYING LAF-3 Much';
  const own = c(TITLE, 'Prakash Poudel', 259, { id: 'own', views: 1_200_000, videoType: 'official' });
  const other = c('Nai Malai Thaha Chhaina', 'Sanjib Parajuli', 262, { views: 90_000_000, videoType: 'official' });
  const fan = c('Nai malai tehi keti chahinxa by Prakash poudel', 'Someone', 272, { id: 'fan', views: 90_000_000, videoType: 'ugc' });

  it("the artist's own video is picked, for the song's title and for the spelling a user types", () => {
    expect(rankVideoCandidates(nai, [own, other]).best).toBeUndefined();
    expect(rankVideoCandidates(nai, [own, other, fan], { loose: true }).best?.id).toBe('own');
    expect(rankVideoCandidates({ ...nai, title: 'Nai malai teii keti chainxa' }, [other, own], { loose: true }).best?.id).toBe('own');
  });
  it('a fan upload or another artist never is, only a suggestion', () => {
    const mata = { id: 's', title: 'Mata Aaba Risauchhu', artists: [{ name: 'Kumar Sanu' }], durationSec: 357 };
    const upload = c('Ma ta aba risauchu boldai boldina by kumar sanu best ever song.', 'UPN', 357, { views: 1_500_000, videoType: 'ugc' });
    expect(rankVideoCandidates(mata, [upload], { loose: true }).best).toBeUndefined();
    expect(suggestVideos(mata, [upload])).toHaveLength(1);
    expect(rankVideoCandidates(nai, [c(TITLE, 'Other Singer', 259, { title: 'आमा मलाई त्यही केटी चाहिन्छ', videoType: 'official', views: 9_000_000 })], { loose: true }).ranked).toEqual([]);
  });
  it('the artist\'s own live version or cover comes first, labelled as one', () => {
    const list = [c('Night Ferry', 'Someone', 228), c('Night Ferry (cover song)', 'Harbour Lights', 228)];
    expect(suggestVideos(song, list).map((x) => [x.channel?.name, x.label])).toEqual([['Harbour Lights', 'Cover'], ['Someone', 'Video']]);
  });
  it('half the title is enough with the artist, and comes last', () => {
    const long = { ...song, title: 'Lanterns Over Quiet Water' };
    const list = [c('Harbour Lights new hit: lanterns and water in autumn', 'Fan', 228), c('Lanterns and water in autumn', 'Fan', 228), c('Lanterns Over Quiet Water', 'Fan', 240)];
    expect(suggestVideos(long, list).map((x) => x.id)).toEqual([list[2].id, list[0].id]);
  });
});

describe('topResults', () => {
  it("keeps YouTube's order, without clips, repeats and audio-only tracks", () => {
    const list = [c('Something else', 'A', 200), c('Short', 'B', 20), c('Something else', 'A', 201), c('Song', 'C', 200, { videoType: 'song' }), c('Another', 'D', 300)];
    expect(topResults(song, list).map((x) => x.title)).toEqual(['Something else', 'Another']);
  });
  it('puts karaoke last and keeps long videos', () => {
    expect(topResults(song, [c('X karaoke', 'A', 200), c('All night', 'B', 5000), c('Y', 'B', 200)]).map((x) => x.title)).toEqual(['All night', 'Y', 'X karaoke']);
  });
});
