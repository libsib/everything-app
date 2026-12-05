/**
 * Elapsed recording time that stops while paused (pure: pass `now` in ms, e.g.
 * `performance.now()`), so bun can test it.
 */
export type Clock = { accumulatedMs: number; runningSince: number | null };

export const startClock = (now: number): Clock => ({ accumulatedMs: 0, runningSince: now });

export function pauseClock(c: Clock, now: number): Clock {
  if (c.runningSince === null) return c;
  return { accumulatedMs: c.accumulatedMs + Math.max(0, now - c.runningSince), runningSince: null };
}

export function resumeClock(c: Clock, now: number): Clock {
  return c.runningSince === null ? { ...c, runningSince: now } : c;
}

export function elapsedMs(c: Clock, now: number): number {
  return c.accumulatedMs + (c.runningSince === null ? 0 : Math.max(0, now - c.runningSince));
}
