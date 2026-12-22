import { createPage, transitionPage, trashPage } from "@pagewell/core";
import type { Locale, WaitingPagePreview } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { type TestSite, testSite } from "../public/public.test-utils.js";
import { sessionCookieOf } from "../server.test-utils.js";

const words = (site: TestSite, locale: Locale, title: string, slug: string) => ({
  locale,
  title,
  slug,
  blocks: [{ id: site.deps.ids.newId(), type: "hero", data: { heading: `${title}!` } }],
});

/** A page in every given language that waits for approval. */
async function waitingPage(site: TestSite, titles: Partial<Record<Locale, string>>) {
  const translations = Object.entries(titles).map(([locale, title]) =>
    words(site, locale as Locale, title, `team-${locale}`),
  );
  const { id } = await createPage(site.deps, site.owner, { translations });
  await transitionPage(site.deps, site.owner, id, { to: "in_review" });
  return id;
}

const read = (site: TestSite, id: string, query = "", cookie: string | undefined = site.cookie) =>
  site.call("GET", `/api/admin/approvals/page/${id}/preview${query}`, cookie ? { cookie } : {});

/** The session of an author: may read pages, may not approve them. */
async function authorCookie(site: TestSite) {
  const made = await site.call("POST", "/api/admin/users", {
    cookie: site.cookie,
    body: { username: "author", displayName: "Author", role: "author" },
  });
  const { invite } = (await made.json()) as { invite: { url: string } };
  const token = new URL(invite.url).hash.replace("#token=", "");
  const body = { token, password: "a long author password for tests" };
  return sessionCookieOf(await site.call("POST", "/api/admin/auth/password/set", { body })) as string;
}

describe("the preview of a waiting page", () => {
  it("draws the page as visitors will see it, without scripts, with the version it shows", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team" });
    const res = await read(site, id);
    expect(res.status).toBe(200);
    const preview = (await res.json()) as WaitingPagePreview;
    expect(preview.html).toContain("Our team!");
    expect(preview.html).toContain(`content="script-src 'none'"`);
    const changes = await site.call("GET", `/api/admin/approvals/page/${id}/changes`, {
      cookie: site.cookie,
    });
    expect(preview.updatedAt).toBe(((await changes.json()) as { updatedAt: string }).updatedAt);
    expect((await site.call("GET", "/en/team-en/")).status).toBe(404);
  });

  it("shows the main language first, and the other one when asked", async () => {
    const site = await testSite(["fa", "en"]);
    const id = await waitingPage(site, { en: "Our team", fa: "تیم ما" });
    const first = (await (await read(site, id)).json()) as WaitingPagePreview;
    expect(first).toMatchObject({ locale: "fa", locales: ["fa", "en"] });
    expect(first.html).toContain('<html lang="fa" dir="rtl">');
    expect(first.html).toContain("تیم ما!");
    const second = (await (await read(site, id, "?locale=en")).json()) as WaitingPagePreview;
    expect(second.html).toContain('<html lang="en" dir="ltr">');
    expect(second.html).toContain("Our team!");
  });

  it("refuses a language the page is not written in, and one the site does not have", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team", fa: "تیم ما" });
    expect((await read(site, id, "?locale=de")).status).toBe(409);
    expect((await read(site, id, "?locale=fa")).status).toBe(409);
  });

  it("does not find a page that was sent back", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team" });
    await transitionPage(site.deps, site.owner, id, { to: "draft", note: "Shorter" });
    expect((await read(site, id)).status).toBe(404);
  });

  it("does not find a waiting page in the trash", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team" });
    await trashPage(site.deps, site.owner, id);
    expect((await read(site, id)).status).toBe(404);
  });

  it("is only for a signed-in person who may approve pages", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team" });
    expect((await read(site, id, "", "")).status).toBe(401);
    const author = await authorCookie(site);
    expect((await site.call("GET", `/api/admin/pages/${id}`, { cookie: author })).status).toBe(200);
    expect((await read(site, id, "", author)).status).toBe(403);
  });

  it("stays well under the query budget", async () => {
    const site = await testSite(["en"]);
    const id = await waitingPage(site, { en: "Our team" });
    site.platform.queries.length = 0;
    expect((await read(site, id)).status).toBe(200);
    expect(site.platform.queries.length).toBeLessThan(20);
  });
});
