/**
 * Compares song titles across scripts and spellings: Nepali and Hindi titles are written in Devanagari or in Latin letters, in many ways
 * ("tehi keti chahinchha", "teii keti chainxa", "तेहि केटि चाहिन्छ"). Pure. Too loose to trust alone: callers also need the artist to match.
 */
import { normalizeTitle } from '../lyrics/normalize';

const CONSONANTS: Record<string, string> = {
  क: 'k', ख: 'k', ग: 'g', घ: 'g', ङ: 'n', च: 'c', छ: 'c', ज: 'j', झ: 'j', ञ: 'n', ट: 't', ठ: 't', ड: 'd', ढ: 'd', ण: 'n', त: 't', थ: 't', द: 'd', ध: 'd', न: 'n',
  प: 'p', फ: 'p', ब: 'b', भ: 'b', म: 'm', र: 'r', ल: 'l', ळ: 'l', व: 'b', श: 's', ष: 's', स: 's', '\u0902': 'n', '\u0901': 'n',
};
const DEVANAGARI = /[\u0900-\u097F]/;

/** The consonants of a word, the same for Devanagari and the usual Latin spellings (chh / ch / x, v / b / w, sh / s, z / j; no vowels, h or y). */
export function consonants(word: string): string {
  const raw = DEVANAGARI.test(word)
    ? [...word].map((c) => CONSONANTS[c] ?? '').join('')
    : word
        .normalize('NFKD')
        .replace(/[^a-z0-9]/g, '')
        .replace(/chh|ch|x/g, 'c')
        .replace(/[sktdpbgj]h/g, (m) => m[0])
        .replace(/f/g, 'p')
        .replace(/[vw]/g, 'b')
        .replace(/z/g, 'j')
        .replace(/q/g, 'k')
        .replace(/[aeiouyh]/g, '');
  return raw.replace(/(.)\1+/g, '$1');
}

/** Words that have a consonant; Gurmukhi is read as Devanagari (the two blocks are laid out alike). */
const words = (s: string): string[] =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u0A00-\u0A7F]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x100))
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter((w) => consonants(w));

/** Share of letter pairs two strings have in common, 0..1. */
export function dice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const left = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) left.set(a.slice(i, i + 2), (left.get(a.slice(i, i + 2)) ?? 0) + 1);
  let common = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const n = left.get(g) ?? 0;
    if (n > 0) {
      common++;
      left.set(g, n - 1);
    }
  }
  return (2 * common) / (a.length + b.length - 2);
}

/** Fewer consonants than this say too little about a title. */
const MIN_CONSONANTS = 4;
/** Two Latin spellings must also look alike with their vowels: "Cold as Ice" is not "Cold Sauce". */
const MIN_LATIN = 0.55;

/** How well the song's title matches the best run of words in the video's title, by sound: 0..1. */
export function soundsLike(songTitle: string, videoTitle: string): number {
  const song = words(normalizeTitle(songTitle).replace(/\(.*?\)/g, ' '));
  const key = song.map(consonants).join('');
  const letters = song.join('');
  if (key.length < MIN_CONSONANTS) return 0;
  const video = words(videoTitle);
  let best = 0;
  for (let i = 0; i < video.length; i++) {
    let run = '';
    let runLetters = '';
    for (let j = i; j < video.length && run.length < key.length * 1.4; j++) {
      run += consonants(video[j]);
      runLetters += video[j];
      if (run.length < key.length * 0.7) continue;
      if (DEVANAGARI.test(letters) || DEVANAGARI.test(runLetters) || dice(letters, runLetters) >= MIN_LATIN) best = Math.max(best, dice(key, run));
    }
  }
  return best;
}
