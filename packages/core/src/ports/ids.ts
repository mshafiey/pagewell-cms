/** Port for new record ids, so tests can use fixed ids. */
export type Ids = { newId(): string };

// Crockford base32, as in the ULID spec.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * ULID: 10 chars of milliseconds + 16 random chars (80 bits). Sorts by time as text.
 * Record ids only: it shows its creation time, so never use it as a session, CSRF or OTP secret.
 */
export function ulid(timeMs: number, random: Uint8Array): string {
  if (!Number.isSafeInteger(timeMs) || timeMs < 0 || timeMs >= 2 ** 48)
    throw new RangeError("ulid time out of range");
  if (random.length < 16) throw new RangeError("ulid needs 16 random bytes");
  let time = "";
  let t = timeMs;
  for (let i = 0; i < 10; i++) {
    time = ALPHABET[t % 32] + time;
    t = Math.floor(t / 32);
  }
  let rand = "";
  for (let i = 0; i < 16; i++) rand += ALPHABET[(random[i] as number) % 32];
  return time + rand;
}

export function createIds(now: () => number = Date.now): Ids {
  return { newId: () => ulid(now(), crypto.getRandomValues(new Uint8Array(16))) };
}

/** Test fake: valid, sortable ULIDs 1, 2, 3, … (the counter sits in the time part, the rest is zero). */
export function seqIds(start = 1): Ids {
  const zeros = new Uint8Array(16);
  let next = start;
  return { newId: () => ulid(next++, zeros) };
}
