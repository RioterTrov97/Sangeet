import { useCallback, useRef, useState } from 'react';

/**
 * Wraps a slow tap action (fetching a playlist, resolving a stream) so the control can show a spinner. While one run is
 * in flight further taps are ignored, which also stops a double tap from queueing the same thing twice.
 */
export function useBusy(): [busy: boolean, run: (job: () => Promise<unknown> | void) => void] {
  const [busy, setBusy] = useState(false);
  const flight = useRef(false);
  const run = useCallback((job: () => Promise<unknown> | void) => {
    if (flight.current) return;
    flight.current = true;
    setBusy(true);
    void Promise.resolve()
      .then(job)
      .catch(() => undefined)
      .finally(() => {
        flight.current = false;
        setBusy(false);
      });
  }, []);
  return [busy, run];
}
