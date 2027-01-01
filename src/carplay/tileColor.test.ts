import { derivePalette } from '../ui/palette/derive';
import { contrast } from '../ui/palette/color';
import type { Track } from '../youtube/models';
import { createTileColor, tileColor } from './tileColor';

const track = (id: string) => ({ kind: 'track', id, title: id, artists: [], artwork: [] }) as unknown as Track;
const red = derivePalette({ background: '#1a2b6d', primary: '#e03020' });
const blue = derivePalette({ background: '#101010', primary: '#2050d0' });
const grey = derivePalette({ background: '#222222', primary: '#888888' });
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('tileColor', () => {
  it('is the vivid colour, on which a white symbol reads', () => {
    for (const p of [red, blue, derivePalette({ background: '#f0e020' })]) {
      expect(tileColor(p)).toBe(p.vivid);
      expect(contrast('#ffffff', p.vivid)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('is grey for a grey cover and without a palette', () => {
    expect(tileColor(grey)).toBeNull();
    expect(tileColor(undefined)).toBeNull();
  });
});

describe('createTileColor', () => {
  const make = (on = () => true) => {
    const sent: (string | null)[] = [];
    const waiting: Record<string, (p: typeof red | undefined) => void> = {};
    const c = createTileColor({ palette: (t) => new Promise((r) => (waiting[t.id] = r)), on, send: async (x) => void sent.push(x), failed: () => {} });
    return { c, sent, waiting };
  };

  it('changes once for each song, when its colour is known', async () => {
    const { c, sent, waiting } = make();
    c.update(track('a'));
    c.update(track('a'));
    expect(sent).toEqual([]);
    waiting.a(red);
    await settle();
    c.update(track('a'));
    await settle();
    expect(sent).toEqual([red.vivid]);
  });
  it('drops the colour of a song that was skipped', async () => {
    const { c, sent, waiting } = make();
    c.update(track('a'));
    c.update(track('b'));
    waiting.b(blue);
    await settle();
    waiting.a(red);
    await settle();
    expect(sent).toEqual([blue.vivid]);
  });
  it('is grey with nothing loaded and with the setting off, and is sent again after connecting', async () => {
    let on = true;
    const { c, sent, waiting } = make(() => on);
    c.update(track('a'));
    waiting.a(red);
    await settle();
    on = false;
    c.update(track('a'));
    await settle();
    c.update(undefined);
    await settle();
    expect(sent).toEqual([red.vivid, null]);
    c.forget();
    c.update(undefined);
    await settle();
    expect(sent).toEqual([red.vivid, null, null]);
  });
  it('a failing palette or car does not throw', async () => {
    const failed = jest.fn();
    const c = createTileColor({ palette: async () => { throw new Error('x'); }, on: () => true, send: () => { throw new Error('gone'); }, failed });
    c.update(track('a'));
    await settle();
    expect(failed).toHaveBeenCalledTimes(1);
  });
});
