import { sql } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { readSiteVersion } from "../live/site-version.js";
import { applySiteDraft, goBackToBefore } from "./apply.service.js";
import { getSiteDraft, getSitePart, undoSiteChange } from "./site-draft.service.js";
import { ai, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";
import { findLiveTheme } from "./theme.repo.js";
import { readThemePreviewToken, THEME_PREVIEW_MS, themePreviewToken } from "./theme.service.js";

// The theme is a part of the site preview: saved checked, undone, applied, gone back.

let env: SiteEnv;
beforeEach(async () => {
  env = await createSiteEnv();
}, 30_000);
afterEach(() => env?.dispose());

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
const setTheme = (t: typeof theme | null) => ({ op: "set_theme" as const, theme: t });

describe("the theme part", () => {
  it("is saved in the preview only, by the AI too, and goes live with Apply", async () => {
    const { step } = await env.change([setTheme(theme)], ai);
    expect((await getSitePart(env.deps, owner, "theme")).data).toEqual(theme);
    expect(await findLiveTheme(env.deps.db)).toBeNull();
    const version = await readSiteVersion(env.deps);
    await applySiteDraft(env.deps, owner, step);
    expect(await findLiveTheme(env.deps.db)).toEqual(theme);
    expect(await readSiteVersion(env.deps)).toBeGreaterThan(version);
  });

  it("refuses a theme with an error and names the file", async () => {
    const bad = { ...theme, files: { ...files, "page.html": "<script>alert(1)</script>" } };
    await expect(env.change([setTheme(bad)])).rejects.toMatchObject({
      code: "validation",
      fields: { "files.page.html": [expect.stringContaining("<script>")] },
    });
    const missing = { name: "x", files: { "layout.html": "{{>body}}" } };
    await expect(env.change([setTheme(missing as typeof theme)])).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("undoes, and goes back to the theme before an Apply", async () => {
    const first = await env.change([setTheme(theme)]);
    await applySiteDraft(env.deps, owner, first.step);
    env.advance(1000);
    const second = await env.change([
      setTheme({ name: "Calm", files: { ...files, "theme.css": "body{margin:1px}" } }),
    ]);
    await undoSiteChange(env.deps, owner, second.step);
    expect((await getSitePart(env.deps, owner, "theme")).data).toEqual(theme);
    const again = await env.change([setTheme({ name: "Calm", files })]);
    const { applied } = await applySiteDraft(env.deps, owner, again.step);
    expect((await findLiveTheme(env.deps.db))?.name).toBe("Calm");
    env.advance(1000);
    const back = await goBackToBefore(env.deps, owner, applied);
    await applySiteDraft(env.deps, owner, back.step);
    expect(await findLiveTheme(env.deps.db)).toEqual(theme);
  });

  it("checks the theme again at Apply: one saved before a check was added does not go live", async () => {
    const { step } = await env.change([setTheme(theme)]);
    const bad = JSON.stringify({ ...theme, files: { ...files, "page.html": "<svg/onload=alert(1)>" } });
    await env.deps.db.run(sql`UPDATE site_draft SET data = ${bad} WHERE "key" = 'theme'`);
    await expect(applySiteDraft(env.deps, owner, step)).rejects.toMatchObject({ code: "validation" });
    expect(await findLiveTheme(env.deps.db)).toBeNull();
  });

  it("a fix sends only the changed files; the others stay, null takes one out", async () => {
    const { step } = await env.change([
      setTheme({ name: "Bold tiles", files: { ...files, "card.html": "<p>{{title}}</p>" } as typeof files }),
    ]);
    await applySiteDraft(env.deps, owner, step);
    const css = "body{margin:2px}";
    await env.change([{ op: "set_theme_files", files: { "theme.css": css, "card.html": null } }], ai);
    expect((await getSitePart(env.deps, owner, "theme")).data).toEqual({
      name: "Bold tiles",
      files: { ...files, "theme.css": css },
    });
    const bad = env.change([{ op: "set_theme_files", files: { "page.html": "<script>1</script>" } }]);
    await expect(bad).rejects.toMatchObject({ code: "validation" });
    const missing = env.change([{ op: "set_theme_files", files: { "page.html": null } }]);
    await expect(missing).rejects.toMatchObject({ code: "validation" });
  });

  it("refuses a fix when there is no theme yet", async () => {
    const fix = env.change([{ op: "set_theme_files", files: { "theme.css": "" } }]);
    await expect(fix).rejects.toMatchObject({
      fields: { "changes.0": [expect.stringContaining("no theme yet")] },
    });
  });

  it("a draft part of an older version is not shown and does not stop Apply", async () => {
    const { step } = await env.change([setTheme(theme)]);
    await env.deps.db.run(
      sql`INSERT INTO site_draft ("key", data, live_at, rev) VALUES ('front', '{}', '2026-01-01', 'old')`,
    );
    const { parts } = await getSiteDraft(env.deps, owner);
    expect(parts.map((p) => p.key)).toEqual(["theme"]);
    await applySiteDraft(env.deps, owner, step);
    expect(await findLiveTheme(env.deps.db)).toEqual(theme);
  });

  it("removes the theme with null", async () => {
    const first = await env.change([setTheme(theme)]);
    await applySiteDraft(env.deps, owner, first.step);
    const gone = await env.change([setTheme(null)]);
    await applySiteDraft(env.deps, owner, gone.step);
    expect(await findLiveTheme(env.deps.db)).toBeNull();
  });

  it("gives a preview link that works for one hour only, and only with our secret", async () => {
    await env.change([setTheme(theme)]);
    const { token } = await themePreviewToken(env.deps, ai, "secret-a", "/en/");
    expect(await readThemePreviewToken(env.deps, "secret-a", token)).toEqual({ path: "/en/", theme });
    expect(await readThemePreviewToken(env.deps, "secret-b", token)).toBeNull();
    expect(await readThemePreviewToken(env.deps, "secret-a", `${token}x`)).toBeNull();
    env.advance(THEME_PREVIEW_MS);
    expect(await readThemePreviewToken(env.deps, "secret-a", token)).toBeNull();
  });
});
