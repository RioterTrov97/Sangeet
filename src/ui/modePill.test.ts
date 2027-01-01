import { pillItems } from './modePill';

const labels = (p: Parameters<typeof pillItems>[0]) => pillItems(p).map((i) => i.label);

describe('pillItems', () => {
  it('every song has Song and Video', () => {
    expect(labels({ carPlay: false, remote: false })).toEqual(['Song', 'Video']);
    expect(labels({ carPlay: false, remote: false, tvHasVideo: false })).toEqual(['Song', 'Video']);
  });
  it('controlling a TV: both, or a lone Song when the TV has no video for it', () => {
    expect(labels({ carPlay: false, remote: true })).toEqual(['Song', 'Video']);
    expect(labels({ carPlay: false, remote: true, tvHasVideo: true })).toEqual(['Song', 'Video']);
    expect(labels({ carPlay: false, remote: true, tvHasVideo: false })).toEqual(['Song']);
  });
  it('CarPlay reads CarPlay, whatever the song has', () => {
    expect(pillItems({ carPlay: true, remote: false })).toEqual([{ key: 'song', label: 'CarPlay', a11y: 'Playing in CarPlay, songs only' }]);
  });
  it('controlling a TV during CarPlay keeps the lone Song', () => {
    expect(labels({ carPlay: true, remote: true, tvHasVideo: true })).toEqual(['Song']);
  });
});
