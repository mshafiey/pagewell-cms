import { fileURLToPath } from "node:url";
import { RATE_LIMITS } from "@pagewell/core/ports";
import { JOBS_EVERY_MINUTES } from "@pagewell/server";
import { describe, expect, it } from "vitest";
import { experimental_readRawConfig } from "wrangler";
import { CLOUDFLARE_SETTINGS } from "./env.js";
import { RATE_RULES, rateLimitBindingName } from "./rate-limit.js";

// The Wrangler config that create-pagewell writes must match what this adapter and core expect.
const TEMPLATE = fileURLToPath(
  new URL("../../create-pagewell/templates/cloudflare/wrangler.jsonc", import.meta.url),
);

type Raw = {
  ratelimits: { name: string; simple: { limit: number; period: number } }[];
  triggers: { crons: string[] };
  vars: Record<string, string>;
  d1_databases: { binding: string }[];
  r2_buckets: { binding: string }[];
  kv_namespaces: { binding: string }[];
  assets: { binding: string; run_worker_first: string[] };
};
const raw = experimental_readRawConfig({ config: TEMPLATE }).rawConfig as unknown as Raw;

describe("the Cloudflare project template", () => {
  it("has one rate-limit binding per core rule, with core's numbers", () => {
    const expected = RATE_RULES.map((rule) => ({
      name: rateLimitBindingName(rule),
      limit: RATE_LIMITS[rule].limit,
      period: RATE_LIMITS[rule].periodSeconds,
    }));
    expect(raw.ratelimits.map((r) => ({ name: r.name, ...r.simple }))).toEqual(expected);
  });

  it("runs the jobs as often as the server expects", () => {
    expect(raw.triggers.crons).toEqual([`*/${JOBS_EVERY_MINUTES} * * * *`]);
  });

  it("names the bindings the adapter reads and keeps secrets out of vars", () => {
    expect([
      raw.d1_databases[0]?.binding,
      raw.r2_buckets[0]?.binding,
      raw.kv_namespaces[0]?.binding,
      raw.assets.binding,
    ]).toEqual(["DB", "MEDIA", "KV", "ASSETS"]);
    expect(Object.keys(raw.vars).sort()).toEqual([...CLOUDFLARE_SETTINGS.vars].sort());
    for (const secret of CLOUDFLARE_SETTINGS.secrets) expect(raw.vars).not.toHaveProperty(secret);
  });

  it("keeps the API, the admin and every page behind the Worker", () => {
    expect(raw.assets.run_worker_first[0]).toBe("/*");
    expect(
      raw.assets.run_worker_first
        .slice(1)
        .every((p) => p.startsWith("!/fonts/") || p === "!/ui.js" || p === "!/forms.js"),
    ).toBe(true);
  });
});
