import { create } from 'zustand';

import { getJson, setJson } from '../util/storage';

export type DownloadQuality = 'normal' | 'high';
export type DownloadSettings = {
  quality: DownloadQuality;
  wifiOnly: boolean;
  /** GB; 0 = unlimited. */
  limitGb: number;
  autoDownloadLiked: boolean;
  /** Automatic offline storage (songs saved whole as they play), MB; 0 = off. */
  autoCacheMb: number;
  /** Songs of the queue saved ahead of the one playing, 1 to 10. */
  autoAhead: number;
  /** Save all of them on mobile data too; off = only the next song. */
  aheadOnMobile: boolean;
};

export const AHEAD_MIN = 1;
export const AHEAD_MAX = 10;
export const clampAhead = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) ? Math.min(AHEAD_MAX, Math.max(AHEAD_MIN, Math.round(n))) : DEFAULTS.autoAhead);

/** Default automatic offline storage on phone and TV. */
export const AUTO_CACHE_DEFAULT_MB = 1024;
export const AUTO_CACHE_OPTIONS_MB = [500, 1024, 2048, 0] as const;

const KEY = 'downloads.settings.v1';
const DEFAULTS: DownloadSettings = { quality: 'normal', wifiOnly: true, limitGb: 0, autoDownloadLiked: false, autoCacheMb: AUTO_CACHE_DEFAULT_MB, autoAhead: 5, aheadOnMobile: false };

export const useDownloadSettings = create<DownloadSettings>(() => {
  const s = { ...DEFAULTS, ...(getJson<Partial<DownloadSettings>>(KEY) ?? {}) };
  return { ...s, autoAhead: clampAhead(s.autoAhead) };
});
export const downloadSettings = () => useDownloadSettings.getState();

export function setDownloadSettings(patch: Partial<DownloadSettings>): void {
  useDownloadSettings.setState('autoAhead' in patch ? { ...patch, autoAhead: clampAhead(patch.autoAhead) } : patch);
  const { quality, wifiOnly, limitGb, autoDownloadLiked, autoCacheMb, autoAhead, aheadOnMobile } = useDownloadSettings.getState();
  setJson(KEY, { quality, wifiOnly, limitGb, autoDownloadLiked, autoCacheMb, autoAhead, aheadOnMobile });
}
