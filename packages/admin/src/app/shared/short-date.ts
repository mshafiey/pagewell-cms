const FORMAT = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** `Nov 18, 09:15` in the viewer's time zone. Intl, not Angular's DatePipe (that adds ~12 kB to the first load). */
export function shortDate(iso: string): string {
  return FORMAT.format(new Date(iso));
}
