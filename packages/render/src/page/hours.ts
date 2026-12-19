import { formatNumber } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";

/** `HH:MM` with the digits of the language. */
export function clock(hhmm: string, locale: Locale): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  const two = (n: number) => formatNumber(n, locale, { minimumIntegerDigits: 2, useGrouping: false });
  return `${two(h)}:${two(m)}`;
}
