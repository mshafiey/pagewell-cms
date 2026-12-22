import { getTheme } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { ADMIN, pageText, person, publish, testSite } from "../mcp.test-utils.js";
import { IN_PREVIEW } from "./website.js";

const files = {
  "layout.html": "<main>{{>body}}</main>",
  "page.html": "<h1>{{page.title}}</h1>",
  "post.html": "<h1>{{post.title}}</h1>{{post.bodyHtml}}",
  "category.html": "<h1>{{category.name}}</h1>",
  "search.html": "{{>pw.search}}",
  "not-found.html": "<p>Not here</p>",
  "theme.css": "body{margin:0}",
};
const theme = { name: "Bold tiles", files };

describe("the website tools", () => {
  it("change the test preview only, and say so", async () => {
    const site = await testSite();
    const answer = await site.call("change_website", { changes: [{ op: "set_theme", theme }] });
    expect(answer).toMatchObject({
      state: "in_test_preview",
      editorUrl: `${ADMIN}/edit`,
      tellTheOwner: IN_PREVIEW,
    });
    expect(await site.call("get_theme", {})).toMatchObject({ state: "draft", theme: { name: "Bold tiles" } });
    expect((await getTheme(site.deps, person(), false)).state).toBe("draft");
  });

  it("read the map and one part of the live website", async () => {
    const site = await testSite();
    const page = await site.call("create_draft_page", {
      translations: [pageText("en", "about")],
      skipProfile: true,
    });
    await publish(site, "page", page.id as string);
    const map = await site.call("get_website", {});
    expect(JSON.stringify(map)).toContain(`page:${page.id}`);
    const part = await site.call("get_website", { part: `page:${page.id}` });
    expect(part).toMatchObject({ key: `page:${page.id}` });
    expect(part).toHaveProperty("rev");
  });

  it("take back the AI's own newest step only", async () => {
    const site = await testSite();
    const { step } = await site.call("change_website", { changes: [{ op: "set_theme", theme }] });
    expect(await site.call("undo_my_change", { step })).toMatchObject({
      undone: step,
      state: "in_test_preview",
    });
    expect(await site.refused("undo_my_change", { step })).toBeTruthy();
  });

  it("run the owner's check, which misses the home page of a new site in every language", async () => {
    const site = await testSite();
    const { checks } = await site.call("check_website");
    const noHome = [expect.objectContaining({ id: "home", name: "Home page" })];
    expect(checks).toEqual({ en: noHome, fa: noHome });
  });

  it("refuse a theme with a script, naming the file", async () => {
    const site = await testSite();
    const bad = { ...theme, files: { ...files, "page.html": "<script>alert(1)</script>" } };
    expect(await site.refused("change_website", { changes: [{ op: "set_theme", theme: bad }] })).toContain(
      "files.page.html",
    );
  });

  it("show the theme's own words to the AI", async () => {
    const site = await testSite();
    const words = { readMore: { en: "Read more", fa: "بیشتر بخوانید" } };
    const withWords = { ...theme, files: { ...files, "words.json": JSON.stringify(words) } };
    await site.call("change_website", { changes: [{ op: "set_theme", theme: withWords }] });
    expect(await site.call("get_theme", {})).toMatchObject({ theme: { words } });
  });

  it("refuse a theme word under a link name, naming words.json", async () => {
    const site = await testSite();
    const bad = { ...theme, files: { ...files, "words.json": '{"href":{"en":"x"}}' } };
    expect(await site.refused("change_website", { changes: [{ op: "set_theme", theme: bad }] })).toContain(
      "words.json",
    );
  });
});
