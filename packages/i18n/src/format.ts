import { LOCALES, type Locale } from "./locales.js";

export interface FormatDateOptions {
  /** IANA zone. Defaults to UTC so static builds give the same output everywhere. */
  timeZone?: string;
  withTime?: boolean;
}

/** Long, human date in the locale's calendar and digits (for example Jalali for Persian). */
export function formatDate(iso: string, locale: Locale, options: FormatDateOptions = {}): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) throw new RangeError(`Invalid date: ${iso}`);
  return new Intl.DateTimeFormat(LOCALES[locale].intlTag, {
    dateStyle: "long",
    timeStyle: options.withTime ? "short" : undefined,
    timeZone: options.timeZone ?? "UTC",
  }).format(date);
}

export function formatNumber(n: number, locale: Locale, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(LOCALES[locale].intlTag, options).format(n);
}
