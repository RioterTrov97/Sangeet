/** Long enough to cover a page or modal sliding in. */
const OPENING_MS = 600;

let shut = false;

/**
 * True for the first tap that opens a screen, false for the ones that land while that screen is still coming in, so a double
 * tap never stacks two. The time starts once the JS thread is free again: taps made while a heavy page mounts are delivered late.
 */
export function passGate(): boolean {
  if (shut) return false;
  shut = true;
  setTimeout(() => setTimeout(() => (shut = false), OPENING_MS), 0);
  return true;
}
