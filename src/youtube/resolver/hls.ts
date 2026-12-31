import { decodableHeight, heightCap, type AudioQuality, type DecoderCaps, type Platform, type VideoQuality } from '../formats';

/**
 * YouTube's HLS manifest (VISIONOS response). Its songs come as short whole files (packed AAC, about 7 s each) with their own
 * URLs, which keep working where one long URL is refused past its first MiB (see cutoff.ts). Pure parsing; the proxy serves the segments.
 */
export type Segment = { url: string; duration: number };
export type Variant = { url: string; itag: number; width: number; height: number; bitrate: number; codecs: string };
export type AudioRendition = { url: string; itag: number };

/** `KEY=value,KEY="quoted, value"` -> object. */
export function attributes(line: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of line.slice(line.indexOf(':') + 1).matchAll(/([A-Z0-9-]+)=(?:"([^"]*)"|([^,]*))/g)) out[m[1]] = m[2] ?? m[3];
  return out;
}

/** RN's URL class is not exact for absolute URLs (it can add a slash), and YouTube's are absolute: those stay untouched. */
const absolute = (url: string, base: string): string => (/^https?:/.test(url) ? url : new URL(url, base).toString());
const itagOf = (url: string): number => Number(/\/itag\/(\d+)/.exec(url)?.[1] ?? 0);
const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean);

export function parseMaster(text: string, base: string): { audio: AudioRendition[]; video: Variant[] } {
  const audio: AudioRendition[] = [];
  const video: Variant[] = [];
  const l = lines(text);
  l.forEach((line, i) => {
    if (line.startsWith('#EXT-X-MEDIA:')) {
      const a = attributes(line);
      // Songs with dubbed tracks list several per quality; the original is the default one.
      if (a.TYPE !== 'AUDIO' || !a.URI) return;
      const url = absolute(a.URI, base);
      const itag = itagOf(url) || Number(a['GROUP-ID']) || 0;
      const at = audio.findIndex((x) => x.itag === itag);
      if (at < 0) audio.push({ url, itag });
      else if (a.DEFAULT === 'YES') audio[at] = { url, itag };
    } else if (line.startsWith('#EXT-X-STREAM-INF:')) {
      const next = l[i + 1];
      if (!next || next.startsWith('#')) return;
      const a = attributes(line);
      const [width, height] = (a.RESOLUTION ?? '').split('x').map(Number);
      const url = absolute(next, base);
      video.push({ url, itag: itagOf(url), width: width || 0, height: height || 0, bitrate: Number(a.BANDWIDTH ?? 0), codecs: (a.CODECS ?? '').split(',').find((c) => !c.startsWith('mp4a'))?.trim() ?? '' });
    }
  });
  return { audio, video };
}

/** Segments of a media playlist. Throws for layouts the proxy does not serve (byte ranges, init segments, keys) and live ones. */
export function parseMedia(text: string, base: string): Segment[] {
  if (/^#EXT-X-(BYTERANGE|MAP|KEY:(?!METHOD=NONE))/m.test(text)) throw new Error('unsupported HLS layout');
  if (!text.includes('#EXT-X-ENDLIST')) throw new Error('live HLS playlist');
  const out: Segment[] = [];
  let duration = 0;
  for (const line of lines(text)) {
    if (line.startsWith('#EXTINF:')) duration = parseFloat(line.slice(8)) || 0;
    else if (!line.startsWith('#')) out.push({ url: absolute(line, base), duration });
  }
  if (!out.length) throw new Error('empty HLS playlist');
  return out;
}

/** 234 = AAC-LC about 128 kbps, 233 = HE-AAC about 48 kbps. */
export const pickAudio = (list: readonly AudioRendition[], q: AudioQuality): AudioRendition | undefined =>
  list.find((a) => a.itag === (q === 'saver' ? 233 : 234)) ?? list[0];

/** Variants within the quality cap that the device decodes, best first: the tallest, H.264 before VP9 at the same height, then the higher bitrate. */
export function rankVariants(list: readonly Variant[], q: VideoQuality, platform: Platform, caps: DecoderCaps = { avc1: { maxHeight: 1080, hw: true } }): Variant[] {
  const codec = (v: Variant) => (v.codecs.startsWith('avc1') ? 'avc1' : /^vp0?9/.test(v.codecs) ? 'vp9' : undefined);
  const ok = list.filter((v) => {
    const c = codec(v);
    if (!c || !v.height || v.height > heightCap(q)) return false;
    return platform === 'ios' ? c === 'avc1' && v.height <= 1080 : v.height <= decodableHeight(c, caps);
  });
  return ok.sort((a, b) => b.height - a.height || Number(codec(a) === 'vp9') - Number(codec(b) === 'vp9') || b.bitrate - a.bitrate);
}

/** The media playlist URL carries its expiry in the path (epoch seconds). */
export const expiryOf = (url: string): number | undefined => {
  const n = Number(/\/expire\/(\d+)/.exec(url)?.[1] ?? 0);
  return n ? n * 1000 : undefined;
};
