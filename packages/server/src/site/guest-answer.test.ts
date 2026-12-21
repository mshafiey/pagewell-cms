import { describe, expect, it } from "vitest";
import { addPost, type TestSite, testSite } from "../public/public.test-utils.js";

const NOTE = "<b>Change</b> the year";

/** A draft post and an answer link to it, made the way the admin does. */
async function answerLink(site: TestSite, slug = "soon") {
  const post = await addPost(site, "en", slug, { title: "Coming soon", draft: true, text: "Body" });
  const res = await site.call("POST", "/api/admin/preview-links", {
    cookie: site.cookie,
    body: { kind: "post", id: post.id, locale: "en", answer: true },
  });
  expect(res.status).toBe(201);
  const { path } = (await res.json()) as { path: string };
  return { post, path, token: path.split("/").pop() as string };
}

/** The guest's browser: no session, the form sent from the answer page itself. */
const send = (site: TestSite, path: string, fields: Record<string, string>, origin?: string) =>
  site.call("POST", path, { body: new URLSearchParams(fields), ...(origin && { origin }) });

const answersOf = (site: TestSite, id: string) =>
  site.call("GET", `/api/admin/preview-links/answers?kind=post&id=${id}`, { cookie: site.cookie });

describe("guest answer page", () => {
  it("shows a script-free form that links to the draft, never stored or indexed", async () => {
    const site = await testSite(["en"]);
    const { path, token } = await answerLink(site);
    const res = await site.call("GET", path, { origin: null });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain(`href="/preview/draft/${token}"`);
    expect(html).toContain('name="decision" value="approve"');
    expect(html).not.toContain("<script");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(res.headers.get("content-security-policy")).toContain("form-action 'self'");
    expect((await site.call("GET", `/preview/draft/${token}`, { origin: null })).status).toBe(200);
  });

  it("records one answer, never draws the note back, and then the link stops working", async () => {
    const site = await testSite(["en"]);
    const { post, path, token } = await answerLink(site);
    const sent = await send(site, path, { decision: "changes", note: "Change the year" });
    expect(sent.status).toBe(200);
    expect(await sent.text()).not.toContain("Change the year");
    const again = await send(site, path, { decision: "approve" });
    expect(again.status).toBe(404);
    expect((await site.call("GET", `/preview/draft/${token}`, { origin: null })).status).toBe(404);
    const list = (await (await answersOf(site, post.id)).json()) as { decision: string; note: string }[];
    expect(list).toMatchObject([{ decision: "changes", note: "Change the year" }]);
  });

  it("refuses a note with HTML and keeps the link open", async () => {
    const site = await testSite(["en"]);
    const { path } = await answerLink(site);
    const res = await send(site, path, { decision: "approve", note: NOTE });
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain("<b>");
    expect((await send(site, path, { decision: "approve" })).status).toBe(200);
  });

  it("refuses an answer sent from another site", async () => {
    const site = await testSite(["en"]);
    const { post, path } = await answerLink(site);
    const res = await send(site, path, { decision: "approve" }, "https://evil.example");
    expect(res.status).toBe(403);
    expect(await (await answersOf(site, post.id)).json()).toEqual([]);
  });

  it("answers the same 404 for a wrong, malformed or plain preview link", async () => {
    const site = await testSite(["en"]);
    const { path } = await answerLink(site);
    const plain = await site.call("POST", "/api/admin/preview-links", {
      cookie: site.cookie,
      body: { kind: "post", id: (await answerLink(site, "other")).post.id, locale: "en" },
    });
    const viewOnly = ((await plain.json()) as { path: string }).path.replace("/draft/", "/answer/");
    for (const wrong of [`${path.slice(0, -1)}A`, "/preview/answer/short", viewOnly]) {
      expect((await site.call("GET", wrong, { origin: null })).status).toBe(404);
      expect((await send(site, wrong, { decision: "approve" })).status).toBe(404);
    }
  });

  it("counts answers per address on the open limit", async () => {
    const site = await testSite(["en"], { limits: { open: { limit: 1, periodSeconds: 60 } } });
    const { path } = await answerLink(site);
    expect((await send(site, path, { decision: "approve", note: "<b>" })).status).toBe(400);
    expect((await send(site, path, { decision: "approve" })).status).toBe(429);
  });

  it("keeps the secret and the note out of the log", async () => {
    const site = await testSite(["en"]);
    const lines: string[] = [];
    site.platform.log = (_level, line) => lines.push(line);
    const { path, token } = await answerLink(site);
    await send(site, path, { decision: "changes", note: "Private remark" });
    await send(site, path, { decision: "changes", note: "Private remark" });
    expect(lines.join("\n")).not.toContain(token);
    expect(lines.join("\n")).not.toContain("Private remark");
  });

  it("gives the guest's secret no way into the admin API", async () => {
    const site = await testSite(["en"]);
    const { post, token } = await answerLink(site);
    const tries: Record<string, string>[] = [
      { authorization: `Bearer ${token}` },
      { cookie: `pw_session=${token}` },
    ];
    for (const headers of tries) {
      const res = await site.call("GET", `/api/admin/preview-links/answers?kind=post&id=${post.id}`, {
        headers,
      });
      expect(res.status).toBe(401);
    }
  });
});
