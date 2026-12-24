import { describe, expect, it } from "vitest";
import { cloudflareApi } from "./cloudflare-api.js";
import {
  ACCOUNT,
  DOMAIN,
  FULL,
  fakeAccount,
  NAME,
  REPO,
  WORKER,
  workerOf,
} from "./cloudflare-api.test-utils.js";
import { prepareParts } from "./cloudflare-parts.js";

const SITE = { name: NAME, repo: REPO };
const TOKEN = "the-token";

function account(there?: Record<string, unknown>) {
  const { fetcher, made } = fakeAccount(there);
  const prepare = (site = {}) => prepareParts(cloudflareApi(TOKEN, fetcher), { ...SITE, ...site });
  return { prepare, made };
}

describe("prepareParts", () => {
  it("makes every part in an empty account, and a sign-in secret", async () => {
    const { prepare, made } = account();
    const live = await prepare();
    expect(live).toMatchObject({ databaseId: "new-db", kvId: "new-kv", siteKey: "new-key" });
    expect(live.publicUrl).toBe("https://site.me.workers.dev");
    expect(live.secrets.TURNSTILE_SECRET_KEY).toBe("new-secret");
    expect(live.secrets.PAGEWELL_SECRET).toMatch(/^[\w-]{43}$/);
    expect(made).toEqual([
      [`${ACCOUNT}/d1/database`, { name: NAME }],
      [`${ACCOUNT}/r2/buckets`, { name: "site-media" }],
      [`${ACCOUNT}/storage/kv/namespaces`, { title: NAME }],
      [`${ACCOUNT}/challenges/widgets`, { name: NAME, domains: ["site.me.workers.dev"], mode: "managed" }],
    ]);
  });

  it("keeps the database and the photos in the region of the site", async () => {
    const { prepare, made } = account();
    await prepare({ region: "weur" });
    expect(made.slice(0, 2)).toEqual([
      [`${ACCOUNT}/d1/database`, { name: NAME, primary_location_hint: "weur" }],
      [`${ACCOUNT}/r2/buckets`, { name: "site-media", locationHint: "weur" }],
    ]);
  });

  it("makes nothing the second time and keeps the sign-in secret", async () => {
    const { prepare, made } = account(FULL);
    const live = await prepare();
    expect(live).toMatchObject({ databaseId: "db", kvId: "kv", siteKey: "key" });
    expect(live.secrets).toEqual({ TURNSTILE_SECRET_KEY: "secret" });
    expect(made).toEqual([]);
  });

  it("stops when it cannot see the Worker or its secrets: a new secret would end every password", async () => {
    for (const path of ["settings", "secrets"]) {
      const { prepare, made } = account({ ...FULL, [`${WORKER}/${path}`]: "denied" });
      const error = await prepare().catch((e: Error) => e);
      expect(error).toMatchObject({ code: 1, status: 403, message: expect.stringContaining("10000 denied") });
      expect(String(error)).not.toContain(TOKEN);
      expect(made).toEqual([]);
    }
  });

  it("never touches a site of another repo, or a Worker without the mark", async () => {
    for (const other of [workerOf("me/other"), { bindings: [] }]) {
      const { prepare, made } = account({ [`${WORKER}/settings`]: other });
      await expect(prepare()).rejects.toThrow("was not made by me/my-site");
      expect(made).toEqual([]);
    }
  });

  it("says what to do in an account without a free address", async () => {
    const { prepare } = account({ [`${ACCOUNT}/workers/subdomain`]: undefined });
    await expect(prepare()).rejects.toThrow("Open Workers & Pages once");
  });

  it("never picks one of several accounts by itself", async () => {
    const { prepare, made } = account({ ...FULL, "/accounts": [{ id: "acc" }, { id: "two" }] });
    await expect(prepare()).rejects.toThrow("more than one account");
    await expect(prepare({ wantedAccount: "three" })).rejects.toThrow("cannot open the account");
    expect((await prepare({ wantedAccount: "acc" })).accountId).toBe("acc");
    expect(made).toEqual([]);
  });

  it("stops at a full list: the part may be further down, and a second one would be made", async () => {
    const full = Array.from({ length: 100 }, (_, i) => ({ id: `kv${i}`, title: `other-${i}` }));
    const stores = `${ACCOUNT}/storage/kv/namespaces`;
    const { prepare, made } = account({ ...FULL, [stores]: full });
    await expect(prepare()).rejects.toThrow("100 or more");
    expect(made).toEqual([]);
    const withOurs = [...full.slice(1), { id: "kv", title: NAME }];
    expect((await account({ ...FULL, [stores]: withOurs }).prepare()).kvId).toBe("kv");
  });

  it("adds a new domain to the bot check that is there, and changes nothing else", async () => {
    const widget = {
      [`${ACCOUNT}/challenges/widgets/key`]: { sitekey: "key", secret: "secret", domains: ["old"] },
    };
    const { prepare, made } = account({ ...FULL, ...DOMAIN, ...widget });
    expect(await prepare({ domain: "shop.test" })).toMatchObject({
      publicUrl: "https://shop.test",
      adminUrl: "https://admin.shop.test",
    });
    expect(made).toEqual([
      [
        `${ACCOUNT}/challenges/widgets/key`,
        { name: NAME, mode: "managed", domains: ["old", "shop.test", "admin.shop.test"] },
      ],
    ]);
  });

  it("makes nothing when the domain is in use", async () => {
    const used = { [`${ACCOUNT}/workers/domains`]: [{ hostname: "shop.test", service: "live-shop" }] };
    const { prepare, made } = account({ ...DOMAIN, ...used });
    await expect(prepare({ domain: "shop.test" })).rejects.toThrow('belongs to the Worker "live-shop"');
    expect(made).toEqual([]);
  });

  it("makes nothing when another Worker has the admin's address", async () => {
    const used = { [`${ACCOUNT}/workers/domains`]: [{ hostname: "admin.shop.test", service: "old-admin" }] };
    const { prepare, made } = account({ ...DOMAIN, ...used });
    await expect(prepare({ domain: "shop.test" })).rejects.toThrow('belongs to the Worker "old-admin"');
    expect(made).toEqual([]);
  });

  it("names the right that the token needs when it opens no account", async () => {
    await expect(account({ "/accounts": [] }).prepare()).rejects.toThrow("Account Settings: Read");
  });
});
