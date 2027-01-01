import { Innertube } from 'youtubei.js/react-native';

import { flattenLibrarySections, getYtLibrary, searchAll, setSessionForTests, setYtLike } from './api';

jest.mock('../util/storage', () => ({ getJson: () => undefined, setJson: () => {}, storage: { getString: () => undefined, set: () => {}, remove: () => {} } }));

type Call = { path: string; body: any };
/** A signed-in session whose requests are answered by `reply` (nothing reaches YouTube). */
async function session(reply: (c: Call) => { status?: number; json?: unknown }): Promise<Call[]> {
  const calls: Call[] = [];
  const yt = await Innertube.create({
    retrieve_player: false,
    generate_session_locally: true,
    cookie: 'SAPISID=test',
    fetch: (async (input: any, init: any) => {
      const call = { path: new URL(String(input?.url ?? input)).pathname.replace('/youtubei/v1', ''), body: JSON.parse(String(init?.body ?? '{}')) };
      if (call.path !== '/config') calls.push(call); // sent once by the library when a session opens
      const { status = 200, json = {} } = reply(call);
      return new Response(JSON.stringify(json), { status });
    }) as typeof fetch,
  });
  setSessionForTests(yt as never);
  return calls;
}
beforeAll(() => void (jest.spyOn(console, 'log').mockImplementation(() => {}), jest.spyOn(console, 'warn').mockImplementation(() => {})));
afterEach(() => setSessionForTests(undefined));

describe('setYtLike', () => {
  it.each([
    [true, '/like/like'],
    [false, '/like/removelike'],
  ])('on=%s sends the video id as an object, as YouTube Music', async (on, path) => {
    const calls = await session(() => ({}));
    await setYtLike('djV11Xbc914', on);
    expect(calls).toHaveLength(1);
    expect(calls[0].path).toBe(path);
    expect(calls[0].body.target).toEqual({ videoId: 'djV11Xbc914' });
    expect(calls[0].body.context.client.clientName).toBe('WEB_REMIX');
  });
  it.each([400, 401, 500])('throws on %s, so the caller can roll back', async (status) => {
    await session(() => ({ status }));
    await expect(setYtLike('djV11Xbc914', true)).rejects.toThrow(String(status));
  });
});

const text = (t: string) => ({ runs: [{ text: t }] });
const chip = (name: string) => ({ chipCloudChipRenderer: { text: text(name), navigationEndpoint: { commandExecutorCommand: { commands: [{ browseEndpoint: { browseId: `F_${name}` } }] } } } });
const album = (id: string) => ({ musicTwoRowItemRenderer: { title: { runs: [{ text: id, navigationEndpoint: { browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ALBUM' } } } } }] }, subtitle: text('Album'), navigationEndpoint: { browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ALBUM' } } } }, thumbnailRenderer: { musicThumbnailRenderer: { thumbnail: { thumbnails: [] } } } } });
const page = (contents: unknown[]) => ({ contents: { singleColumnBrowseResultsRenderer: { tabs: [{ tabRenderer: { content: { sectionListRenderer: { contents, header: { musicSideAlignedItemRenderer: { startItems: [{ chipCloudRenderer: { chips: ['Playlists', 'Albums', 'Artists'].map(chip) } }] } } } } } }] } } });
const grid = (...items: unknown[]) => ({ gridRenderer: { items } });
const wrapped = (...contents: unknown[]) => ({ itemSectionRenderer: { contents } });
const message = { messageRenderer: { text: text('Nothing here') } };

describe('getYtLibrary', () => {
  it('reads a landing page and lists that come inside item sections', async () => {
    await session(({ body }) => ({ json: page(body.browseId === 'F_Albums' ? [wrapped(grid(album('MPREb_one')))] : [wrapped(grid())]) }));
    const lib = await getYtLibrary();
    expect(lib.albums.map((a) => a.id)).toEqual(['MPREb_one']);
    expect(lib.complete.albums).toBe(true);
  });
  it('a section it cannot read makes that part incomplete, never complete and empty', async () => {
    await session(({ body }) => ({ json: page(body.browseId === 'F_Albums' ? [wrapped(message)] : [grid()]) }));
    const lib = await getYtLibrary();
    expect(lib.albums).toEqual([]);
    expect(lib.complete).toMatchObject({ albums: false, playlists: true, artists: true });
  });
  it('one failing part leaves the others alone', async () => {
    await session(({ body }) => (body.browseId === 'F_Playlists' ? { status: 500 } : { json: page([grid(...(body.browseId === 'F_Albums' ? [album('MPREb_one')] : []))]) }));
    const lib = await getYtLibrary();
    expect(lib.albums).toHaveLength(1);
    expect(lib.complete).toMatchObject({ playlists: false, albums: true });
  });
  it('a failing landing page does not throw away the rest: every part is just incomplete', async () => {
    await session(() => ({ status: 500 }));
    await expect(getYtLibrary()).resolves.toMatchObject({ complete: { liked: false, playlists: false, albums: false, artists: false } });
  });
});

it('flattenLibrarySections keeps plain lists and names what it drops', () => {
  const data = page([grid(1), wrapped(grid(2), message)]);
  expect(flattenLibrarySections(data)).toEqual(['messageRenderer']);
  expect(data.contents.singleColumnBrowseResultsRenderer.tabs[0].tabRenderer.content.sectionListRenderer.contents).toEqual([grid(1), grid(2)]);
});

it('a song or video as the top search result keeps its length and says when it is a video', async () => {
  const card = (type: string, last: string) => ({ contents: { tabbedSearchResultsRenderer: { tabs: [{ tabRenderer: { selected: true, title: 'YT Music', content: { sectionListRenderer: { contents: [{ musicCardShelfRenderer: { title: text('Fix You'), subtitle: { runs: [{ text: 'Video' }, { text: ' • ' }, { text: 'Coldplay', navigationEndpoint: { browseEndpoint: { browseId: 'UCIaFw5VBEK8qaW6nRpx_qnw' } } }, { text: ' • ' }, { text: last }] }, thumbnail: { musicThumbnailRenderer: { thumbnail: { thumbnails: [] } } }, onTap: { watchEndpoint: { videoId: 'k4V3Mo61fJM', watchEndpointMusicSupportedConfigs: { watchEndpointMusicConfig: { musicVideoType: type } } } } } }] } } } }] } } });
  await session(() => ({ json: card('MUSIC_VIDEO_TYPE_OMV', '4:54') }));
  expect((await searchAll('x'))[0].items[0]).toMatchObject({ id: 'k4V3Mo61fJM', durationSec: 294, videoType: 'official', isVideo: true });
  await session(() => ({ json: card('MUSIC_VIDEO_TYPE_ATV', '1:02:03') }));
  expect((await searchAll('x'))[0].items[0]).toMatchObject({ durationSec: 3723, videoType: 'song', isVideo: undefined });
});
