export type ResolvedStream = {
  /** Upstream (googlevideo) URL. */
  url: string;
  mimeType: string;
  contentLength: number;
  /** Epoch ms. */
  expiresAt: number;
  itag: number;
  initRange?: { start: number; end: number };
  indexRange?: { start: number; end: number };
  userAgent?: string;
  /** Extra upstream request headers (the backup server's bearer token). */
  headers?: Record<string, string>;
  /** Which source produced this stream, for logs and diagnostics. */
  source?: string;
  client?: string;
  /** On-device clients that failed before this one succeeded. */
  failed?: { client: string; error?: string }[];
  codecs?: string;
  width?: number;
  height?: number;
  bitrate?: number;
  durationMs?: number;
  /** The song or video as short files played in order (HLS); `url` then only serves the first MiB. */
  segments?: { url: string; duration: number }[];
  /** The low-quality last resort: play it, but keep it nowhere. */
  temporary?: boolean;
};

export interface StreamResolver {
  resolve(videoId: string, opts?: { fresh?: boolean; clients?: string[]; /** Last resort: smallest audio / 360p video. */ lowQuality?: boolean }): Promise<ResolvedStream>;
}
