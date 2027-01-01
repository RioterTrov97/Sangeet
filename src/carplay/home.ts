import { homeOrder, itemKey } from '../home/layout';
import type { MusicItem, Shelf, Track } from '../youtube/models';

/**
 * The sections of CarPlay's Home: the same ones as For you on the phone, in the phone's order (`homeOrder`) and with its
 * titles. Pure; `homeData.ts` gathers the data.
 */

/** Something on Home that is not a YouTube item: a mix made here, Liked Songs, a download. */
export type HomeLink = {
  kind: 'link';
  id: string;
  title: string;
  subtitle: string;
  /** A picture's address, or a symbol. */
  image: string;
  /** What a card plays (a context key). */
  ctx: string;
  /** The screen with its songs (`open:` is added); without one a row in a list plays too. */
  open?: string;
};
export type HomeItem = MusicItem | HomeLink;

/** `items` is everything (the heading opens it), `cards` what Home shows of it. */
export type HomeSection = { id: string; title: string; items: HomeItem[]; cards: HomeItem[] };

type Titled = { title: string; items: HomeItem[] };
export type HomeInput = {
  signedIn: boolean;
  personalised: boolean;
  followed: boolean;
  quick: { title: string; tracks: Track[] };
  jump: HomeItem[];
  /** Pins, or the user's playlists without any. */
  pinned: Titled;
  /** The phone's large card (Supermix or the top artist's mix) comes first: a card alone on its line looks unfinished. */
  made: HomeItem[];
  because?: Titled;
  followedNew: HomeItem[];
  offline: HomeItem[];
  artists: HomeItem[];
  newReleases: HomeItem[];
  charts: HomeItem[];
  feed: Shelf[];
};

/** Cards under every heading but the first, and the most under the first. */
export const SECTION_CARDS = 4;
export const MAX_FIRST_CARDS = 6;
/** CarPlay shows at least this many rows in a list, and a heading with its cards is one row. */
export const MAX_SECTIONS = 12;
const PER_LINE = 2;

const keyOf = (i: HomeItem) => (i.kind === 'link' ? `link-${i.id}` : itemKey(i));

export type HomeFit = {
  /** Cards that fill the first screen (`homeCardCount`). */
  first?: number;
  /** Rows CarPlay allows in this car. */
  limit?: number;
  /** Songs that are somewhere else already: the one in the player and the one Resume offers. */
  hide?: (string | undefined)[];
  /** Cards the first section leaves free (Resume). */
  reserved?: number;
};

/**
 * Empty sections are left out, nothing is on Home twice, and the cards fill whole lines (only a section with a single thing
 * has a single card). What does not fit in CarPlay's limit is cut from the end.
 */
export function homeSections(d: HomeInput, { first = SECTION_CARDS, limit = MAX_SECTIONS, hide = [], reserved = 0 }: HomeFit = {}): HomeSection[] {
  const seen = new Set(hide.filter(Boolean).map((id) => `track-${id}`));
  const own: Partial<Record<string, Titled>> = {
    quick: { title: d.quick.title, items: d.quick.tracks },
    jump: { title: 'Jump back in', items: d.jump },
    pinned: d.pinned,
    made: { title: 'Made for you', items: d.made },
    because: d.because,
    followedNew: { title: 'New from artists you follow', items: d.followedNew },
    offline: { title: 'Ready offline', items: d.offline },
    artists: { title: 'Your artists', items: d.artists },
    newReleases: { title: 'New releases', items: d.newReleases },
    charts: { title: 'Top playlists', items: d.charts },
  };
  const all = homeOrder(d).flatMap((id): (Titled & { id: string })[] => {
    if (id === 'feed') return d.feed.map((s, i) => ({ id: `feed-${i}`, title: s.title || 'For you', items: s.items }));
    const s = own[id];
    return s ? [{ id, ...s }] : [];
  });
  const out: HomeSection[] = [];
  for (const s of all) {
    if (out.length >= Math.min(limit, MAX_SECTIONS)) break;
    const keys = new Set<string>();
    const fresh = s.items.filter((i) => !seen.has(keyOf(i)) && !keys.has(keyOf(i)) && !!keys.add(keyOf(i)));
    const free = s.id === 'quick' ? reserved : 0;
    const max = (s.id === 'quick' ? Math.min(Math.max(first, SECTION_CARDS), MAX_FIRST_CARDS) : SECTION_CARDS) - free;
    const n = Math.min(fresh.length, max);
    const cards = fresh.slice(0, n - ((n + free) % PER_LINE) || n);
    if (!cards.length) continue;
    cards.forEach((i) => seen.add(keyOf(i)));
    out.push({ ...s, cards });
  }
  return out;
}
