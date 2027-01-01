import type { LyricsLookup } from '../lyrics/types';
import type { Track } from '../youtube/models';
import { createLyricsButton } from './lyricsButton';

const track = (id: string) => ({ kind: 'track', id, title: id, artists: [], artwork: [] }) as Track;
const NONE: LyricsLookup = { status: 'none', lyrics: null };
const FAILED: LyricsLookup = { status: 'failed', lyrics: null };
const READY: LyricsLookup = { status: 'ready', lyrics: { plain: 'x', source: 'x', providerId: 'lrclib' } };
const settle = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

function setup(answers: Record<string, LyricsLookup>) {
  const lookup = jest.fn(async (t: Track) => answers[t.id]);
  const setDisabled = jest.fn();
  return { answers, lookup, setDisabled, button: createLyricsButton({ lookup, setDisabled }) };
}

describe('CarPlay lyrics button', () => {
  it('goes off for a song without lyrics and is on for the next one', async () => {
    const { lookup, setDisabled, button } = setup({ a: NONE, b: READY });
    button.update(track('a'));
    expect(button.isDisabled('a')).toBe(false); // still looking
    await settle();
    expect(setDisabled.mock.calls).toEqual([['a', true]]);
    expect(button.isDisabled('a')).toBe(true);
    button.update(track('a'));
    expect(lookup).toHaveBeenCalledTimes(1);
    button.update(track('b'));
    await settle();
    expect(button.isDisabled('b')).toBe(false);
    expect(setDisabled).toHaveBeenCalledTimes(1);
  });

  it('stays on when the lookup failed, and looks again once the connection is back', async () => {
    const { answers, lookup, setDisabled, button } = setup({ a: FAILED });
    button.update(track('a'));
    await settle();
    expect(setDisabled).not.toHaveBeenCalled();
    answers.a = NONE;
    button.retry(track('a'));
    await settle();
    expect(setDisabled.mock.calls).toEqual([['a', true]]);
    button.retry(track('a'));
    expect(lookup).toHaveBeenCalledTimes(2); // it is known now
  });

  it('comes back on when lyrics turn up later', async () => {
    const { answers, setDisabled, button } = setup({ a: NONE, b: READY });
    button.update(track('a'));
    await settle();
    answers.a = READY;
    button.update(track('b'));
    button.update(track('a'));
    await settle();
    expect(setDisabled.mock.calls).toEqual([['a', true], ['a', false]]);
  });

  it('does nothing without a song', () => {
    const { lookup, button } = setup({});
    button.update(undefined);
    button.retry(undefined);
    expect(lookup).not.toHaveBeenCalled();
    expect(button.isDisabled(undefined)).toBe(false);
  });
});
