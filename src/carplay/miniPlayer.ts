import type { PlayerStoreState } from '../player/store';

type Song = Pick<PlayerStoreState, 'queue' | 'index' | 'status'>;

/** CarPlay's mini player says "Not Playing" without a song. Anything loaded or playing shows it. */
export const showsMiniPlayer = (s: Song): boolean => !!s.queue[s.index] || s.status === 'playing' || s.status === 'buffering';

/** Tells CarPlay only when it changed. A call that failed is made again with the next change in the player. */
export function createMiniPlayer(set: (shown: boolean) => Promise<unknown> | undefined, warn: (e: unknown) => void) {
  let told: boolean | undefined;
  return {
    update(s: Song): void {
      const shown = showsMiniPlayer(s);
      if (shown === told) return;
      told = shown;
      Promise.resolve()
        .then(() => set(shown))
        .catch((e) => {
          told = undefined;
          warn(e);
        });
    },
    /** On connect: say it again. */
    forget(): void {
      told = undefined;
    },
  };
}
