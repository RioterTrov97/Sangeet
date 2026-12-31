import type { Artist } from '../youtube/models';

/** Pure rules behind the "Pick artists you like" screen. */

/** The bottom button: what tapping it does with the current choice. */
export function pickLabel(before: ReadonlySet<string>, now: ReadonlySet<string>): string {
  const added = [...now].filter((id) => !before.has(id)).length;
  const removed = [...before].filter((id) => !now.has(id)).length;
  if (removed) return 'Save changes';
  if (added) return `Follow ${added} artist${added === 1 ? '' : 's'}`;
  return before.size ? 'Done' : 'Skip for now';
}

/** Grid order: artists chosen from a search first (newest first), then the ones already followed, then the popular ones. */
export function pickGrid(chosen: Artist[], followed: Artist[], popular: Artist[]): Artist[] {
  const seen = new Set<string>();
  return [...chosen, ...followed, ...popular].filter((a) => (seen.has(a.id) ? false : (seen.add(a.id), true)));
}
