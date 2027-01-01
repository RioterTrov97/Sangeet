/** The pages behind the Settings list, by route (`/settings/<id>`). */
export const SETTINGS_PAGES = {
  account: 'Account',
  quality: 'Playback quality',
  downloads: 'Downloads and storage',
  lyrics: 'Lyrics',
  mixes: 'Your Mixes',
  appearance: 'Appearance',
  language: 'Language and region',
  server: 'Backup server',
  updates: 'Updates',
  about: 'About and licenses',
} as const;
export type SettingsPageId = keyof typeof SETTINGS_PAGES;

export const isSettingsPage = (v: unknown): v is SettingsPageId => typeof v === 'string' && Object.prototype.hasOwnProperty.call(SETTINGS_PAGES, v);

/** "4 sources", "1 source", "Off". */
export const sourcesNote = (on: number): string => (on === 0 ? 'Off' : on === 1 ? '1 source' : `${on} sources`);

/** One word when language and region are the same choice (both System default), else both. */
export const localeNote = (lang: string, region: string): string => (lang === region ? lang : `${lang}, ${region}`);

/**
 * Widths (0 to 1) of the storage bar. The whole bar is the room the user allowed: the storage limit plus the space for songs
 * saved as you play. Without a storage limit downloads count as what they use now, so only the automatic part has room left.
 */
export function storageBar(used: { downloads: number; auto: number }, allowed: { downloads: number; auto: number }): { downloads: number; auto: number } {
  const total = Math.max(used.downloads, allowed.downloads) + Math.max(used.auto, allowed.auto);
  return total > 0 ? { downloads: used.downloads / total, auto: used.auto / total } : { downloads: 0, auto: 0 };
}
