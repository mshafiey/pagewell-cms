/** A moment as a `datetime-local` field writes it: this computer's time, to the minute. */
export function localMinute(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** The UTC time of what a person typed in a `datetime-local` field; null when it is empty or has passed. */
export function atTime(typed: string, now: Date): string | null {
  const date = new Date(typed);
  return date > now ? date.toISOString() : null;
}
