import { consonants, soundsLike } from './spelling';

const VIDEO = 'NAI MALAI ...(आमा तेहि केटि चाहिन्छ ) PRAKASH POUDEL  Nepali SONG OF THE YEAR 2001-CRYING LAF-3 Much';

describe('soundsLike', () => {
  it('reads Devanagari and the many Latin spellings the same', () => {
    expect(['chahincha', 'chahinchha', 'chainxa', 'चाहिन्छ'].map(consonants)).toEqual(['cnc', 'cnc', 'cnc', 'cnc']);
    expect(soundsLike('Nai Malai Tyahi Keti Chahincha', VIDEO)).toBeGreaterThanOrEqual(0.8);
    expect(soundsLike('Nai malai teii keti chainxa', VIDEO)).toBeGreaterThanOrEqual(0.8);
    expect(soundsLike('Nai malai teii keti chainxa', 'Nai Malai Tyahi Keti Chahincha')).toBe(1);
    expect(soundsLike('Junkeri', 'जुनकिरी - Bipul Chettri')).toBe(1);
    expect(soundsLike('चुलेसीमा', 'Chulesima | Sanjeev Singh')).toBe(1);
  });
  it('does not match other songs', () => {
    expect(soundsLike('Nai Malai Tyahi Keti Chahincha', 'Nai Malai Thaha Chhaina')).toBeLessThan(0.8);
    expect(soundsLike('Nai Malai Tyahi Keti Chahincha', 'ShreeGo - Malai Tei Keti Chahiyo')).toBeLessThan(0.8);
    expect(soundsLike('Cold as Ice', 'Cold Sauce')).toBeLessThan(0.8);
  });
  it('says nothing for a title with too few consonants', () => {
    expect(soundsLike('Maya', 'माया')).toBe(0);
  });
});
