import { useCallback, useRef } from "react";

/**
 * Runs an async action at most once at a time. Calls made while it is still running are ignored.
 * It uses a ref (not state), so a second click in the same tick, before React re-renders and
 * disables the button, is blocked too.
 *
 * Pass a `key` for per-row actions: the same key is blocked while running, other keys are not
 * (e.g. toggling two different rows at once is fine, toggling the same row twice is not).
 */
export function useSingleFlight() {
  const running = useRef(new Set<string>());

  return useCallback(async <T>(action: () => Promise<T>, key = ""): Promise<T | undefined> => {
    if (running.current.has(key)) return undefined;
    running.current.add(key);
    try {
      return await action();
    } finally {
      running.current.delete(key);
    }
  }, []);
}
