import { act, create } from 'react-test-renderer';

import type { Track } from '../youtube/models';
import type { LyricsLookup } from './types';
import { useLyrics, type LyricsState } from './useLyrics';

const mockLookup = jest.fn<Promise<LyricsLookup>, [Track]>();
let mockBack: (() => void)[] = [];
jest.mock('./index', () => ({ lookupLyrics: (t: Track) => mockLookup(t) }));
jest.mock('../downloads/net', () => ({ onBackOnline: (fn: () => void) => (mockBack.push(fn), () => void (mockBack = mockBack.filter((f) => f !== fn))) }));
jest.mock('../remote/phone', () => ({ useRemote: () => undefined, setTvLyricsOffset: jest.fn() }));
jest.mock('../video/controller', () => ({ useVideoStore: () => false }));
jest.mock('../video/useVideoShift', () => ({ useVideoShift: () => 0 }));
jest.mock('./settings', () => ({ useLyricsOffsets: () => 0, setLyricsOffset: jest.fn() }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const track = (id: string) => ({ kind: 'track', id, title: id, artists: [], artwork: [] }) as Track;
const FAILED: LyricsLookup = { status: 'failed', lyrics: null };
const NONE: LyricsLookup = { status: 'none', lyrics: null };
const READY: LyricsLookup = { status: 'ready', lyrics: { plain: 'x', source: 'x', providerId: 'lrclib' } };

async function setup(id = 'a') {
  const out = {} as { s: LyricsState };
  function Probe({ id: i }: { id: string }) {
    out.s = useLyrics(track(i));
    return null;
  }
  let root!: ReturnType<typeof create>;
  await act(async () => void (root = create(<Probe id={id} />)));
  return { out, to: (i: string) => act(async () => root.update(<Probe id={i} />)) };
}

beforeEach(() => {
  mockLookup.mockReset();
  mockBack = [];
});

describe('useLyrics', () => {
  it('tells none from failed', async () => {
    mockLookup.mockResolvedValueOnce(NONE).mockResolvedValueOnce(FAILED);
    const { out, to } = await setup();
    expect(out.s.status).toBe('none');
    await to('b');
    expect(out.s.status).toBe('failed');
  });

  it('looks again on retry', async () => {
    mockLookup.mockResolvedValueOnce(FAILED).mockResolvedValueOnce(READY);
    const { out } = await setup();
    act(() => out.s.retry());
    expect(out.s.status).toBe('loading');
    await act(async () => {});
    expect(out.s).toMatchObject({ status: 'ready', lyrics: { plain: 'x' } });
    expect(mockLookup).toHaveBeenCalledTimes(2);
  });

  it('looks again once when the connection is back, and only after a failure', async () => {
    mockLookup.mockResolvedValueOnce(FAILED).mockResolvedValueOnce(NONE);
    const { out } = await setup();
    expect(mockBack).toHaveLength(1);
    await act(async () => mockBack[0]());
    expect(out.s.status).toBe('none');
    expect(mockLookup).toHaveBeenCalledTimes(2);
    expect(mockBack).toHaveLength(0);
  });
});
