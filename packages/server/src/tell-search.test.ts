import { transitionPost, updateSettings } from "@pagewell/core";
import { searchKey } from "@pagewell/core/public";
import { beforeEach, describe, expect, it } from "vitest";
import { addCategory, addPage, addPost, type TestSite, testSite } from "./public/public.test-utils.js";
import { createServer } from "./server.js";

// Bing and others hear of each new, changed or removed page, when the owner turned it on (ADR 0104).

const HOUR = 3_600_000;
const SITE = "https://site.example";
const BING = "www.bing.com";
type Message = { host: string; key: string; urlList: string[] };

let s: TestSite;
let sent: { to: string; message: Message }[];
/** What each search engine answers; 200 when it is not named. */
let answers: Record<string, () => Response>;

const server = createServer();
const run = () => server.runJobs(s.platform);
/** Runs until the search engines had their turn: the runs before still have other work. */
async function runs(count = 4) {
  for (let i = 0; i < count; i++) await run();
}
const turnOn = (on = true) => updateSettings(s.deps, s.owner, { tellSearchEngines: on });
const url = (path: string) => `${SITE}${path}`;

beforeEach(async () => {
  s = await testSite(["en", "fa"]);
  sent = [];
  answers = {};
  s.platform.config = { ...s.platform.config, env: "production", siteOrigin: SITE };
  s.platform.fetch = async (to, init) => {
    sent.push({ to: to.host, message: JSON.parse(init.body ?? "") });
    return answers[to.host]?.() ?? new Response(null, { status: 200 });
  };
});

describe("telling the search engines", () => {
  it("is off until the owner turns it on", async () => {
    await addPost(s, "en", "first");
    await runs();
    expect(sent).toEqual([]);
    await turnOn();
    await runs();
    expect(sent).toHaveLength(1);
  });

  it("sends every open page once, then only what is new, changed or gone", async () => {
    const first = await addPost(s, "en", "first");
    await addPost(s, "en", "hidden", { draft: true });
    await turnOn();
    await runs();
    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toBe(BING);
    expect(sent[0]?.message.host).toBe("site.example");
    expect(sent[0]?.message.urlList.sort()).toEqual([url("/en/"), url("/en/first/"), url("/fa/")]);
    s.platform.clock.advance(HOUR);
    await runs();
    expect(sent).toHaveLength(1);
    await addPost(s, "fa", "second");
    await transitionPost(s.deps, s.owner, first.id, { to: "draft" });
    await runs();
    expect(sent[1]?.message.urlList.sort()).toEqual([url("/en/first/"), url("/fa/second/")]);
  });

  it("asks the next one when Bing is busy, and waits as long as they say", async () => {
    const busy = () => new Response(null, { status: 429, headers: { "retry-after": "7200" } });
    answers = { [BING]: busy, "api.indexnow.org": busy, "search.seznam.cz": busy };
    await turnOn();
    await runs();
    expect(sent.map((m) => m.to)).toEqual([BING, "api.indexnow.org", "search.seznam.cz"]);
    answers = { [BING]: busy };
    s.platform.clock.advance(1.9 * HOUR);
    await runs();
    expect(sent).toHaveLength(3);
    s.platform.clock.advance(0.2 * HOUR);
    await runs();
    expect(sent.slice(3).map((m) => m.to)).toEqual([BING, "api.indexnow.org"]);
    expect(sent[4]?.message).toEqual(sent[0]?.message);
  });

  it("does not ask the others when the message itself is refused", async () => {
    answers = { [BING]: () => new Response(null, { status: 403 }) };
    await turnOn();
    await runs();
    expect(sent.map((m) => m.to)).toEqual([BING]);
  });

  it("stays silent on a computer of a developer and for the sample site", async () => {
    await turnOn();
    s.platform.config = { ...s.platform.config, env: "local" };
    await runs();
    s.platform.config = { ...s.platform.config, env: "production" };
    // The admin of this site is at the address of the tests; its sample site needs nothing else.
    const started = await s.call("POST", "/api/admin/sandbox/start", {
      cookie: s.cookie,
      body: { preset: "company" },
    });
    expect(started.status).toBeLessThan(300);
    await runs();
    expect(sent).toEqual([]);
  });

  it("keeps the run under 50 queries, on a site with every language", async () => {
    await updateSettings(s.deps, s.owner, { locales: ["en", "fa", "de"], tellSearchEngines: true });
    for (const locale of ["en", "fa", "de"] as const) {
      await addCategory(s, locale, `topic-${locale}`);
      await addPage(s, locale, `page-${locale}`);
      await addPost(s, locale, `post-${locale}`);
    }
    for (let i = 0; i < 4 && sent.length === 0; i++) {
      s.platform.queries.length = 0;
      const { ran } = await run();
      expect(s.platform.queries.length).toBeLessThan(50);
      // Nothing runs after the message.
      if (sent.length > 0) expect(ran.at(-1)).toBe("tell the search engines");
    }
    expect(sent[0]?.message.urlList).toHaveLength(12);
  });
});

describe("the key of the messages", () => {
  it("is shown at its own address only, and differs per site", async () => {
    await turnOn();
    await runs();
    const key = sent[0]?.message.key ?? "";
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    const answer = await s.call("GET", `/${key}.txt`);
    expect(answer.status).toBe(200);
    expect(await answer.text()).toBe(key);
    expect(answer.headers.get("x-robots-tag")).toBe("noindex");
    expect((await s.call("GET", `/${"0".repeat(32)}.txt`)).status).toBe(404);
    expect(await searchKey(s.platform.config, "https://other.example")).not.toBe(key);
  });
});
