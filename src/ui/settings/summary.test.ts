import { isSettingsPage, localeNote, sourcesNote, storageBar } from './summary';

describe('settings summaries', () => {
  it('knows its pages', () => {
    expect(isSettingsPage('mixes')).toBe(true);
    expect(isSettingsPage('toString')).toBe(false);
    expect(isSettingsPage(undefined)).toBe(false);
  });
  it('counts lyrics sources', () => {
    expect([0, 1, 4].map(sourcesNote)).toEqual(['Off', '1 source', '4 sources']);
  });
  it('joins language and region only when they differ', () => {
    expect(localeNote('System default', 'System default')).toBe('System default');
    expect(localeNote('Nepali', 'Nepal')).toBe('Nepali, Nepal');
  });
  it('fills the storage bar against the room allowed', () => {
    expect(storageBar({ downloads: 1, auto: 1 }, { downloads: 2, auto: 2 })).toEqual({ downloads: 0.25, auto: 0.25 });
    // No storage limit: downloads take what they use.
    expect(storageBar({ downloads: 2, auto: 1 }, { downloads: 0, auto: 2 })).toEqual({ downloads: 0.5, auto: 0.25 });
    // Over the allowance never overflows; nothing at all is an empty bar.
    expect(storageBar({ downloads: 3, auto: 1 }, { downloads: 1, auto: 0 })).toEqual({ downloads: 0.75, auto: 0.25 });
    expect(storageBar({ downloads: 0, auto: 0 }, { downloads: 0, auto: 0 })).toEqual({ downloads: 0, auto: 0 });
  });
});
