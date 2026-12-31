import { expiryOf, parseMaster, parseMedia, pickAudio, rankVariants, type Variant } from './hls';

const master = `#EXTM3U
#EXT-X-MEDIA:URI="https://m/itag/233/x",TYPE=AUDIO,GROUP-ID="233",NAME="Default",DEFAULT=YES
#EXT-X-MEDIA:URI="https://m/itag/234/dub",TYPE=AUDIO,GROUP-ID="234",NAME="Dub, French",DEFAULT=NO
#EXT-X-MEDIA:URI="https://m/itag/234/orig",TYPE=AUDIO,GROUP-ID="234",NAME="Original",DEFAULT=YES
#EXT-X-STREAM-INF:BANDWIDTH=900000,CODECS="avc1.4D401F,mp4a.40.2",RESOLUTION=1280x720,AUDIO="234"
https://m/itag/232/v
#EXT-X-STREAM-INF:BANDWIDTH=3000000,CODECS="vp09.00.40.08,mp4a.40.2",RESOLUTION=1920x1080,AUDIO="234"
https://m/itag/614/v
`;

describe('YouTube HLS', () => {
  it('reads the qualities and prefers the original audio track', () => {
    const m = parseMaster(master, 'https://m/');
    expect(m.audio).toEqual([{ url: 'https://m/itag/233/x', itag: 233 }, { url: 'https://m/itag/234/orig', itag: 234 }]);
    expect(m.video[0]).toEqual({ url: 'https://m/itag/232/v', itag: 232, width: 1280, height: 720, bitrate: 900000, codecs: 'avc1.4D401F' });
    expect(pickAudio(m.audio, 'max')?.itag).toBe(234);
    expect(pickAudio(m.audio, 'saver')?.itag).toBe(233);
    expect(pickAudio(m.audio.slice(0, 1), 'max')?.itag).toBe(233);
  });

  it('picks H.264 on iOS, what the box decodes on Android, within the cap', () => {
    const { video } = parseMaster(master, 'https://m/');
    expect(rankVariants(video, 'max', 'ios').map((v) => v.itag)).toEqual([232]);
    expect(rankVariants(video, 'max', 'android', { avc1: { maxHeight: 1080, hw: true }, vp9: { maxHeight: 2160, hw: true } }).map((v) => v.itag)).toEqual([614, 232]);
    expect(rankVariants(video, '480', 'ios')).toEqual([]);
    const same: Variant[] = [{ ...video[0], itag: 1, bitrate: 5 }, { ...video[0], itag: 2, bitrate: 9 }];
    expect(rankVariants(same, 'max', 'ios')[0].itag).toBe(2);
  });

  it('lists the segments, and refuses layouts the proxy cannot serve', () => {
    expect(parseMedia('#EXTM3U\n#EXTINF:7.012,\nhttps://s/0?a=1\r\n#EXTINF:3,\nseg1\n#EXT-X-ENDLIST', 'https://s/list')).toEqual([
      { url: 'https://s/0?a=1', duration: 7.012 },
      { url: 'https://s/seg1', duration: 3 },
    ]);
    expect(() => parseMedia('#EXTINF:7,\n#EXT-X-BYTERANGE:5@0\na\n#EXT-X-ENDLIST', 'https://s/')).toThrow('unsupported');
    expect(() => parseMedia('#EXTINF:7,\na', 'https://s/')).toThrow('live');
    expect(() => parseMedia('#EXTM3U\n#EXT-X-ENDLIST', 'https://s/')).toThrow('empty');
  });

  it('reads the expiry from the path', () => {
    expect(expiryOf('https://m/expire/1790000000/ei/x')).toBe(1790000000000);
    expect(expiryOf('https://m/x')).toBeUndefined();
  });
});
