import { act, create } from 'react-test-renderer';

import { LOOKING_AFTER_MS, hasLyrics, lyricsButton, lyricsShown, useLyricsView } from './lyricsChoice';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
type Status = Parameters<typeof useLyricsView>[0];

describe('lyrics button and view', () => {
  it('counts plain lyrics, but not empty text', () => {
    expect(hasLyrics({ plain: 'x', source: '', providerId: 'lrclib' })).toBe(true);
    expect(hasLyrics({ plain: ' ', synced: [], source: '', providerId: 'lrclib' })).toBe(false);
    expect(hasLyrics(null)).toBe(false);
  });
  it('has one look for each state', () => {
    expect(lyricsButton({ shown: false, status: 'loading', has: false })).toBe('looking');
    expect(lyricsButton({ shown: false, status: 'ready', has: true })).toBe('ready');
    expect(lyricsButton({ shown: false, status: 'none', has: false })).toBe('none');
    expect(lyricsButton({ shown: false, status: 'failed', has: false })).toBe('failed');
    expect(lyricsButton({ shown: true, status: 'loading', has: false })).toBe('on');
  });
  it('shows the lyrics only when wanted and there', () => {
    expect(lyricsShown({ want: true, shown: true, status: 'none', has: false })).toBe(false);
    expect(lyricsShown({ want: true, shown: true, status: 'failed', has: false })).toBe(false);
    expect(lyricsShown({ want: true, shown: true, status: 'loading', has: false })).toBe(true);
    expect(lyricsShown({ want: true, shown: false, status: 'loading', has: false })).toBe(false);
    expect(lyricsShown({ want: false, shown: false, status: 'ready', has: true })).toBe(false);
  });
});

describe('useLyricsView', () => {
  beforeEach(() => void jest.useFakeTimers());
  afterEach(() => void jest.useRealTimers());

  function setup(first: Status) {
    const out = {} as { v: ReturnType<typeof useLyricsView> };
    function Probe({ status }: { status: Status }) {
      out.v = useLyricsView(status, status === 'ready');
      return null;
    }
    let root!: ReturnType<typeof create>;
    act(() => void (root = create(<Probe status={first} />)));
    return {
      look: () => [out.v.shown ? 'lyrics' : 'cover', out.v.button],
      to: (status: Status) => act(() => root.update(<Probe status={status} />)),
      show: (on: boolean) => act(() => out.v.show(on)),
      wait: (ms: number) => act(() => void jest.advanceTimersByTime(ms)),
    };
  }

  it('goes back to the cover for songs without lyrics, and returns with the next that has them', () => {
    const p = setup('ready');
    p.show(true);
    expect(p.look()).toEqual(['lyrics', 'on']);
    p.to('loading');
    expect(p.look()).toEqual(['lyrics', 'on']);
    p.to('none');
    expect(p.look()).toEqual(['cover', 'none']);
    p.to('loading');
    expect(p.look()).toEqual(['cover', 'none']); // no jump to an empty lyrics page between two such songs
    p.to('failed');
    expect(p.look()).toEqual(['cover', 'failed']);
    p.to('loading');
    p.to('ready');
    expect(p.look()).toEqual(['lyrics', 'on']);
  });

  it('stays closed once closed', () => {
    const p = setup('ready');
    p.show(true);
    p.show(false);
    p.to('loading');
    p.to('ready');
    expect(p.look()).toEqual(['cover', 'ready']);
  });

  it('dims only when a lookup takes a moment', () => {
    const p = setup('ready');
    p.to('loading');
    p.wait(LOOKING_AFTER_MS - 1);
    expect(p.look()).toEqual(['cover', 'ready']);
    p.wait(1);
    expect(p.look()).toEqual(['cover', 'looking']);
    p.to('ready');
    expect(p.look()).toEqual(['cover', 'ready']);
  });
});
