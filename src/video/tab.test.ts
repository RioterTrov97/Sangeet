import { isOtherRecording, lengthsDiffer, videoCaption, videoTabView } from './tab';

const idle = { playing: false, local: false, offline: false, looking: false, failed: false, suggestions: 0 as number | undefined };

describe('videoTabView', () => {
  it('a playing or loading video wins, then phone files, then offline', () => {
    expect(videoTabView({ ...idle, playing: true, offline: true })).toBe('playing');
    expect(videoTabView({ ...idle, local: true, offline: true })).toBe('local');
    expect(videoTabView({ ...idle, offline: true, looking: true, suggestions: 3 })).toBe('offline');
  });
  it('looking, then the list, then none', () => {
    expect(videoTabView({ ...idle, looking: true, suggestions: 3 })).toBe('looking');
    expect(videoTabView({ ...idle, suggestions: 2 })).toBe('list');
    expect(videoTabView(idle)).toBe('none');
  });
  it('a lookup that failed part way never says there are no videos, but shows what it knows', () => {
    expect(videoTabView({ ...idle, failed: true })).toBe('failed');
    expect(videoTabView({ ...idle, suggestions: undefined })).toBe('failed');
    expect(videoTabView({ ...idle, failed: true, suggestions: 1 })).toBe('list');
  });
});

describe('isOtherRecording', () => {
  const p = { songSec: 228, offsetKnown: false };
  it('a live version or cover of another length plays on its own times; the same length keeps the position', () => {
    expect(isOtherRecording({ ...p, videoSec: 302, label: 'Live' })).toBe(true);
    expect(isOtherRecording({ ...p, videoSec: 211, label: 'Cover' })).toBe(true);
    expect(isOtherRecording({ ...p, videoSec: 229, label: 'Live' })).toBe(false);
  });
  it('another upload may have a short intro, but not a clearly different length', () => {
    expect(isOtherRecording({ ...p, videoSec: 240, label: 'Fan upload' })).toBe(false);
    expect(isOtherRecording({ ...p, videoSec: 290, label: 'Video' })).toBe(true);
    expect(isOtherRecording({ ...p, videoSec: 150, label: 'Lyric video' })).toBe(true);
  });
  it('unknown lengths: only a live version or cover counts; a matched sound never does', () => {
    expect(isOtherRecording({ videoSec: 302, label: 'Live', offsetKnown: false })).toBe(true);
    expect(isOtherRecording({ videoSec: 302, label: 'Video', offsetKnown: false })).toBe(false);
    expect(isOtherRecording({ ...p, videoSec: 302, label: 'Live', offsetKnown: true })).toBe(false);
  });
});

it('lengths differ only beyond 60 s, and only when both are known', () => {
  expect([260, 261, 140, 139].map((v) => lengthsDiffer(200, v))).toEqual([false, true, false, true]);
  expect(lengthsDiffer(undefined, 500)).toBe(false);
  expect(lengthsDiffer(200, undefined)).toBe(false);
});

it('captions name the version and the channel', () => {
  expect(videoCaption('Live', 'Harbour Lights')).toBe('Live version, from Harbour Lights');
  expect(videoCaption('Cover', undefined)).toBe('Cover');
});
