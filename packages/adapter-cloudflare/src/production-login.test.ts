import { createDeps, createSetupLink } from "@pagewell/core";
import { TURNSTILE_ORIGIN } from "@pagewell/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { applyCoreMigrations, type LocalSite, localSite } from "./local.test-utils.js";
import { createCloudflarePlatform } from "./platform.js";
import { createWorker } from "./worker.js";

// A production site (a public https URL) with Turnstile keys: the owner signs in with a solved token.
// Cloudflare's siteverify is faked; every other request goes to the real fetch.

const ORIGIN = "https://site.example";
const SOLVED = "solved-turnstile-token";
const OWNER = { username: "owner", displayName: "Owner", password: "a long owner password for tests" };

let site: LocalSite | undefined;
afterEach(async () => {
  vi.unstubAllGlobals();
  await site?.dispose();
  site = undefined;
});

function fakeSiteverify(): void {
  const realFetch = globalThis.fetch;
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    if (!String(input).startsWith(`${TURNSTILE_ORIGIN}/turnstile/v0/siteverify`))
      return realFetch(input, init);
    const form = init?.body as FormData;
    const success = form.get("response") === SOLVED && form.get("secret") === "test-only-turnstile-secret";
    return Response.json({ success, hostname: "site.example" });
  });
}

async function productionSite() {
  site = await localSite();
  await applyCoreMigrations(site.env);
  const env = {
    ...site.env,
    PUBLIC_URL: ORIGIN,
    TURNSTILE_SITE_KEY: "test-site-key",
    TURNSTILE_SECRET_KEY: "test-only-turnstile-secret",
  };
  const options = { cache: site.cache, log: () => {} };
  const worker = createWorker({ platform: options });
  const call = (method: string, path: string, body?: unknown) =>
    worker.fetch(
      new Request(`${ORIGIN}${path}`, {
        method,
        headers: {
          origin: ORIGIN,
          "cf-connecting-ip": "192.0.2.1",
          ...(body !== undefined && { "content-type": "application/json" }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      }),
      env,
      (site as LocalSite).ctx,
    );
  const platform = createCloudflarePlatform(env, site.ctx, options);
  const link = await createSetupLink(createDeps(platform, "test"));
  if (!link) throw new Error("an owner exists already");
  expect((await call("POST", "/api/admin/auth/setup", { token: link.token, ...OWNER })).status).toBe(201);
  return call;
}

describe("sign-in on a production Cloudflare site", () => {
  it("gives the admin the site key and lets the widget's origin into the admin page", async () => {
    fakeSiteverify();
    const call = await productionSite();
    const config = await call("GET", "/api/admin/auth/login-config");
    expect(await config.json()).toEqual({ captchaSiteKey: "test-site-key", email: false, setupEmail: false });
    const csp = (await call("GET", "/admin/")).headers.get("content-security-policy") ?? "";
    expect(csp).toContain(`script-src 'self' ${TURNSTILE_ORIGIN};`);
    expect(csp).toContain(`frame-src 'self' ${TURNSTILE_ORIGIN};`);
  });

  it("signs in with a solved token and refuses the stand-in token", async () => {
    fakeSiteverify();
    const call = await productionSite();
    const login = { login: OWNER.username, password: OWNER.password };
    expect((await call("POST", "/api/admin/auth/login", { ...login, captchaToken: "none" })).status).toBe(
      400,
    );
    const res = await call("POST", "/api/admin/auth/login", { ...login, captchaToken: SOLVED });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "signed_in" });
    expect(res.headers.get("set-cookie")).toContain("__Host-pw_session=");
  });
});
