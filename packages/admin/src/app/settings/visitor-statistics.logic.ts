export type CounterService = "cloudflare" | "ga4";
/** The app's own settings (`plugins/analytics/src/settings.ts`). */
type Stored = { provider?: unknown; token?: unknown; measurementId?: unknown };
export type Counter = { service: CounterService; value: string };

/** The settings of the statistics app as the card shows them; Cloudflare while nothing is chosen. */
export function counterOf(settings: Stored): Counter {
  const service = settings.provider === "ga4" ? "ga4" : "cloudflare";
  const value = service === "ga4" ? settings.measurementId : settings.token;
  return { service, value: typeof value === "string" ? value : "" };
}

/** The settings to save, on top of the stored ones: the id of the other service stays. An empty value counts nobody. */
export function counterSettings(
  stored: Record<string, unknown>,
  { service, value }: Counter,
): Record<string, unknown> {
  const id = value.trim();
  const key = service === "ga4" ? "measurementId" : "token";
  const { [key]: _old, ...others } = stored;
  return id ? { ...others, provider: service, [key]: id } : { ...others, provider: "none" };
}
