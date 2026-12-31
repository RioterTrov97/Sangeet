import { log, logWarn, timed } from '../../util/log';
import { perfFirstStream } from './firstStream';
import { extractorBridge, type ExtractorBridge } from '../extractor/bridge';
import type { StreamInfo } from '../extractor/protocol';
import StreamProxy from '../../../modules/stream-proxy';
import { describeAudio, type AudioQuality, type VideoQuality } from '../formats';
import { noteHighQuality } from './quality';
import { currentQuality, decoderCaps, osName } from './qualitySettings';
import { useStreamInfo } from './streamInfo';
import { StreamCache } from './cache';
import { cutoffSeen, noteCutoff } from './cutoff';
import { expiryOf, parseMaster, parseMedia, pickAudio, rankVariants, type Segment, type Variant } from './hls';
import type { ResolvedStream, StreamResolver } from './types';

/**
 * Verifies the URL serves bytes by fetching only its first two bytes (`Range: bytes=0-1`). Native fetch: no CORS involved.
 * Do NOT probe the last byte: some googlevideo edges (seen on a NZ edge, rr1---sn-hufvjvgx-ntqz) answer a tail range with an
 * empty 403 even though the URL, PoToken, signature and `n` are all valid and `bytes=0-1` returns 206.
 */
export async function validate(s: ResolvedStream): Promise<void> {
  await probeBytes(s, 0, '');
}

async function probeBytes(s: ResolvedStream, from: number, label: string): Promise<void> {
  const res = await fetch(s.url, {
    headers: { Range: `bytes=${from}-${from + 1}`, ...(s.userAgent ? { 'User-Agent': s.userAgent } : {}) },
  });
  if (res.status !== 206 && res.status !== 200) throw new Error(`validation HTTP ${res.status}${label}`);
  const len = (await res.arrayBuffer()).byteLength;
  if (len < 1) throw new Error(`validation returned no bytes${label}`);
}

const PAST_FIRST_MIB = 1_310_720;
/** Clients not probed in the background: TV serves the whole file, VISIONOS is checked before playback (`isCut`). */
export const NO_CUTOFF_CLIENTS: ReadonlySet<string> = new Set(['VISIONOS', 'TV']);

/**
 * Some clients' URLs (measured: IOS) serve the first 1 MiB and answer 403 for every later byte, which cuts a song at ~64 s.
 * This probes just past that mark (not the tail, see above). It is NOT on the start path: it runs in the background after
 * playback began, and a failure re-resolves with the next client (see onLateReject) while the recovery path resumes playback.
 */
export async function validateDeep(s: ResolvedStream): Promise<void> {
  if (s.client && NO_CUTOFF_CLIENTS.has(s.client)) return;
  if (s.contentLength > PAST_FIRST_MIB + 4096) await probeBytes(s, PAST_FIRST_MIB, ' past 1 MiB');
}

async function text(url: string, userAgent?: string): Promise<string> {
  const res = await fetch(url, { headers: userAgent ? { 'User-Agent': userAgent } : {} });
  if (res.status !== 200) throw new Error(`HLS HTTP ${res.status}`);
  return res.text();
}

/** True when this stream's URL is refused past its first MiB (or a cut one was seen lately); false when it is whole or cannot be told. */
async function isCut(s: ResolvedStream): Promise<boolean> {
  if (cutoffSeen()) return true;
  if (s.contentLength <= PAST_FIRST_MIB + 4096) return false; // hardly anything to cut
  try {
    await probeBytes(s, PAST_FIRST_MIB, ' past 1 MiB');
    return false;
  } catch (e) {
    if (!(e instanceof Error) || !e.message.startsWith('validation HTTP 403')) return false;
    noteCutoff();
    logWarn('resolver', 'YouTube cuts files here: songs load in segments');
    return true;
  }
}

/** The same song or video through YouTube's HLS segments, at the asked quality. */
export async function viaSegments(s: ResolvedStream, hlsUrl: string, q: { audio: AudioQuality; video: VideoQuality }, video: boolean): Promise<ResolvedStream> {
  const master = parseMaster(await text(hlsUrl, s.userAgent), hlsUrl);
  const load = async (url: string) => parseMedia(await text(url, s.userAgent), url);
  const os = osName();
  let variant: Variant | undefined;
  let segments: Segment[] | undefined;
  let left = video ? rankVariants(master.video, q.video, os, os === 'android' ? decoderCaps(readCaps) : undefined) : [];
  while (left.length && !segments) {
    variant = left[0];
    try {
      segments = await load(variant.url);
    } catch (e) {
      // VP9 comes as byte ranges of fragmented MP4, which the proxy does not serve: on to the best of the other codec.
      const codec = variant.codecs.slice(0, 3);
      if (left.every((v) => v.codecs.startsWith(codec))) throw e;
      left = left.filter((v) => !v.codecs.startsWith(codec));
    }
  }
  const picked = video ? variant : pickAudio(master.audio, q.audio);
  if (!picked) throw new Error('no HLS rendition');
  segments ??= await load(picked.url);
  const audioBitrate = picked.itag === 233 ? 49_000 : 129_000;
  return {
    ...s,
    segments,
    itag: picked.itag,
    expiresAt: Math.min(s.expiresAt, expiryOf(picked.url) ?? s.expiresAt),
    durationMs: Math.round(segments.reduce((n, x) => n + x.duration, 0) * 1000),
    ...(variant ? { codecs: variant.codecs, width: variant.width, height: variant.height, bitrate: variant.bitrate } : { bitrate: audioBitrate, codecs: picked.itag === 233 ? 'mp4a.40.5' : 'mp4a.40.2' }),
  };
}

function readCaps() {
  try {
    return (StreamProxy as { decoderCaps?: () => import('../formats').DecoderCaps }).decoderCaps?.();
  } catch {
    return undefined;
  }
}

export class OnDeviceResolver implements StreamResolver {
  private cache = new StreamCache();
  private inflight = new Map<string, Promise<ResolvedStream>>();

  constructor(
    private readonly bridge: ExtractorBridge = extractorBridge,
    private readonly validateFn: (s: ResolvedStream) => Promise<void> = validate,
    private readonly deepFn: (s: ResolvedStream) => Promise<void> = validateDeep,
    /** Called when the background past-1-MiB check fails for a stream that already started playing. */
    public onLateReject?: (videoId: string, client: string, message: string) => void,
  ) {}

  resolve(videoId: string, opts?: { fresh?: boolean; clients?: string[]; lowQuality?: boolean }): Promise<ResolvedStream> {
    // Streams are cached per quality setting: changing it applies from the next resolve, never to a track already playing.
    const q = currentQuality();
    videoId = `${videoId}${/^[vm]:/.test(videoId) ? `#${q.video}` : `#${q.audio}`}`;
    if (opts?.fresh) {
      this.cache.delete(videoId);
      this.inflight.delete(videoId); // a fresh resolve starts its own run; an older, slower one can no longer overwrite it (generations)
    }
    const cached = this.cache.get(videoId);
    if (cached) {
      log('resolver', `cache hit ${videoId}`);
      return Promise.resolve(cached);
    }
    let p = this.inflight.get(videoId);
    if (!p) {
      const gen = this.cache.begin(videoId);
      const run: Promise<ResolvedStream> = this.doResolve(videoId, opts?.clients, opts?.lowQuality, gen).finally(() => {
        if (this.inflight.get(videoId) === run) this.inflight.delete(videoId);
      });
      p = run;
      this.inflight.set(videoId, run);
    }
    return p;
  }

  private async doResolve(videoId: string, clients?: string[], lowQuality?: boolean, gen?: number): Promise<ResolvedStream> {
    const start = Date.now();
    await timed('resolver', 'extractor ready', () => this.bridge.whenReady());
    // Keys `v:<id>` (adaptive video) and `m:<id>` (muxed itag 18) resolve video formats; plain ids resolve audio.
    const [bare] = videoId.split('#');
    const video = /^([vm]):(.+)$/.exec(bare);
    const q = lowQuality ? { audio: 'saver' as const, video: '360' as const } : currentQuality();
    const os = osName();
    let remaining = clients;
    const rejected: { client: string; error?: string }[] = [];
    let stream!: ResolvedStream;
    let info!: StreamInfo;
    for (;;) {
      info = await timed('resolver', `extract ${bare}`, () =>
        video
          ? this.bridge.request<StreamInfo>('getVideoStream', { videoId: video[2], kind: video[1] === 'm' ? 'muxed' : 'adaptive', clients: remaining, video: q.video, os, caps: os === 'android' ? decoderCaps(readCaps) : undefined }, 60_000)
          : this.bridge.request<StreamInfo>('getStream', { videoId: bare, clients: remaining, audio: q.audio, os }, 60_000),
      );
      log('resolver', `client=${info.client} itag=${info.itag} len=${info.contentLength} steps=${JSON.stringify(info.timings)}`);
      stream = { ...info, source: 'device', failed: [...rejected, ...(info.failed ?? [])] };
      try {
        await timed('resolver', 'validate', () => this.validateFn(stream));
        if (info.client === 'VISIONOS' && info.hlsUrl && video?.[1] !== 'm' && (await isCut(stream))) {
          const hlsUrl = info.hlsUrl;
          try {
            stream = await timed('resolver', 'segments', () => viaSegments(stream, hlsUrl, q, !!video));
          } catch (e) {
            // The first minute still plays from the plain URL.
            logWarn('resolver', `${bare}: no segments`, e instanceof Error ? e.message : e);
          }
        }
        break;
      } catch (e) {
        // A client whose URL does not serve the whole file (403 at start or past 1 MiB) is dropped; the next one is tried.
        const msg = e instanceof Error ? e.message : String(e);
        const next = remaining && info.client ? remaining.filter((c) => c !== info.client) : [];
        if (!info.client || !remaining || next.length === 0) {
          if (rejected.length) throw new Error(`ATTEMPTS ${video ? 'video' : 'audio'} ${JSON.stringify([...rejected, { client: info.client ?? '?', error: msg }])}`);
          throw e;
        }
        rejected.push({ client: info.client, error: msg });
        log('resolver', `client ${info.client} rejected by validation (${msg}); trying ${next.join(',')}`);
        remaining = next;
      }
    }
    if (info.hasHigh) noteHighQuality();
    if (!video) useStreamInfo.getState().set(bare, `${describeAudio({ itag: stream.itag, mime_type: info.mimeType, bitrate: stream.bitrate })} (itag ${stream.itag})`);
    else log('resolver', `video ${bare} itag ${stream.itag} ${stream.codecs} ${stream.width}x${stream.height} ${stream.bitrate}bps (setting ${q.video})`);
    // The low-quality last resort is for now only: not kept for the next play, nor saved on the device (`temporary`).
    if (lowQuality) stream.temporary = true;
    else if (!this.cache.set(videoId, stream, gen)) log('resolver', `${videoId}: a newer resolve is in charge; this result is not cached`);
    // Off the start path: the deep check runs after we return.
    if (stream.client && !NO_CUTOFF_CLIENTS.has(stream.client) && !video) {
      void this.deepFn(stream).catch((e) => {
        const msg = e instanceof Error ? e.message : String(e);
        logWarn('resolver', `${bare} ${stream.client} fails past 1 MiB (${msg}); switching client in the background`);
        this.cache.delete(videoId);
        this.onLateReject?.(bare, stream.client!, msg);
      });
    }
    log('resolver', `resolved ${videoId} in ${Date.now() - start}ms`);
    perfFirstStream(Date.now() - start);
    return stream;
  }
}
