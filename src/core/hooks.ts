/**
 * No-op hook used when an optional host hook is absent (host version without that service,
 * or an unconfigured plugin instance). It reports "nothing" so components can keep their
 * hook order stable instead of branching before hooks.
 */
import type { UseHook } from '../host';

export function fallbackHook<S>(): UseHook<S> {
  return ((_selector: (snapshot: S) => unknown) => null) as unknown as UseHook<S>;
}
