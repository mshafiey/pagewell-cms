/** Port for the current time, so tests can freeze it. Times are ISO 8601 UTC strings. */
export type Clock = { now(): string };

export const systemClock: Clock = { now: () => new Date().toISOString() };

/** Test fake: a clock that moves only when the test says so. */
export type FixedClock = Clock & {
  /** Moves the clock forward by `ms` milliseconds. */
  advance(ms: number): void;
  set(iso: string): void;
};

const toMs = (iso: string) => {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new RangeError(`not an ISO time: ${iso}`);
  return ms;
};

export function fixedClock(start = "2026-01-01T00:00:00.000Z"): FixedClock {
  let ms = toMs(start);
  return {
    now: () => new Date(ms).toISOString(),
    advance: (by) => {
      ms += by;
    },
    set: (iso) => {
      ms = toMs(iso);
    },
  };
}

/** Milliseconds of a clock's current time, for ports that count time (TTL, rate windows). */
export const clockMs = (clock: Clock) => Date.parse(clock.now());
