import { artistPicture, saveArtistPicture, useArtistPictures, withPicture } from './artistPictures';

const mockSaved: Record<string, unknown> = {};
jest.mock('../util/storage', () => ({ getJson: () => undefined, setJson: (k: string, v: unknown) => void (mockSaved[k] = v) }));

const art = (url: string) => [{ url, width: 540, height: 225 }];

describe('artist pictures', () => {
  beforeEach(() => useArtistPictures.setState({}, true));

  it('replaces a list picture with the one from the page, once known', () => {
    const played = { id: 'a', name: 'A', artwork: art('song-cover') };
    expect(withPicture(played)).toBe(played);
    saveArtistPicture('a', art('page'));
    expect(withPicture(played)).toEqual({ ...played, artwork: art('page') });
    expect(Object.values(mockSaved)).toEqual([{ a: art('page')[0] }]);
  });

  it('keeps the known picture when a page has none, and takes a new one', () => {
    saveArtistPicture('a', art('one'));
    saveArtistPicture('a', []);
    expect(artistPicture('a')).toEqual(art('one'));
    saveArtistPicture('a', art('two'));
    expect(artistPicture('a')).toEqual(art('two'));
  });

  it('drops the oldest beyond the limit', () => {
    for (let i = 0; i <= 500; i++) saveArtistPicture(`x${i}`, art(`${i}`));
    expect(artistPicture('x0')).toBeUndefined();
    expect(artistPicture('x500')).toEqual(art('500'));
  });
});
