import type { PagePart } from "@pagewell/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { expectAudited } from "../content.test-utils.js";
import { readSiteVersion } from "../live/site-version.js";
import { listMenus } from "../menus/menus.service.js";
import { getPage, setHomePage, updatePage } from "../pages/pages.service.js";
import { createPost } from "../posts/posts.service.js";
import { searchContent } from "../search/search.service.js";
import { getSettings } from "../settings/settings.service.js";
import { applySiteDraft, goBackToBefore } from "./apply.service.js";
import {
  getSiteDraft,
  keepMySiteChange,
  throwAwaySiteChanges,
  undoSiteChange,
} from "./site-draft.service.js";
import { ai, as, blockId, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let env: SiteEnv;
let about: string;
beforeEach(async () => {
  env = await createSiteEnv();
  about = `page:${env.about.id}`;
}, 30_000);
afterEach(() => env?.dispose());

const NEW = "01JC0000000000000000000P01";
const hi = { label: "Hi", target: { kind: "page" as const, id: NEW }, children: [] };
const newPage = (slug = "team") => ({
  op: "add_page" as const,
  id: NEW,
  translations: [{ locale: "en" as const, title: "Zebra team", slug, blocks: [] }],
});
const rename = (title: string) => ({
  op: "set_page" as const,
  page: env.about.id,
  locale: "en" as const,
  fields: { title },
});

/** Everything the live site is made of. */
async function liveSite() {
  const pages = await Promise.all([env.home.id, env.about.id].map((id) => getPage(env.deps, owner, id)));
  return {
    pages: pages.map(({ status, isHome, trashedAt, translations }) => ({
      status,
      isHome,
      trashed: trashedAt !== null,
      translations,
    })),
    menus: await listMenus(env.deps, owner),
    brand: (await getSettings(env.deps)).settings.brand,
    siteName: (await getSettings(env.deps)).settings.siteName,
    search: (await searchContent(env.deps, { q: "about", locale: "en" })).items.length,
  };
}

const changeAll = () =>
  env.change([
    { op: "set_look", look: { accent: "#112233" } },
    { op: "set_texts", locale: "en", texts: { name: "Example 2", slogan: "Fresh" } },
    newPage(),
    { op: "add_menu_item", menu: "main", locale: "en", item: hi },
    { op: "add_menu_item", menu: "main", locale: "fa", item: hi },
    { op: "remove_page", page: env.about.id },
  ]);

describe("Apply", () => {
  it("moves every kind of change to the live site with one version bump", async () => {
    const before = await readSiteVersion(env.deps);
    const { step } = await changeAll();
    env.advance(1000);
    await expectAudited(env, "site_draft.apply", () => applySiteDraft(env.deps, owner, step));
    expect(await readSiteVersion(env.deps)).toBe(before + 1);

    const page = await getPage(env.deps, owner, NEW);
    expect(page).toMatchObject({ status: "published", isHome: false, trashedAt: null });
    expect(page.translations[0]).toMatchObject({ title: "Zebra team", slug: "team", blocks: [] });
    expect(await getPage(env.deps, owner, env.about.id)).toMatchObject({ status: "draft" });
    expect((await getPage(env.deps, owner, env.about.id)).trashedAt).not.toBeNull();
    const menus = await listMenus(env.deps, owner);
    expect(menus.map((m) => [m.locale, m.items.at(-1)?.label])).toEqual([
      ["en", "Hi"],
      ["fa", "Hi"],
    ]);
    expect((await getSettings(env.deps)).settings.brand?.look.accent).toBe("#112233"); // 32.14a
    const { settings } = await getSettings(env.deps);
    expect(settings.siteName[0]?.name).toBe("Example 2");
    expect(settings.siteTexts).toEqual([{ locale: "en", slogan: "Fresh" }]);
    expect((await searchContent(env.deps, { q: "zebra", locale: "en" })).items).toHaveLength(1);
    expect((await searchContent(env.deps, { q: "about", locale: "en" })).items).toHaveLength(0);
    expect(await getSiteDraft(env.deps, owner)).toMatchObject({ parts: [], steps: [], canApply: true });
  });

  it("keeps the order, style and words of a page exactly", async () => {
    const { step } = await env.change([rename("About us")]);
    const draft = await env.read<PagePart>(about);
    await applySiteDraft(env.deps, owner, step);
    expect(await env.read<PagePart>(about)).toEqual(draft);
  });

  it("lets two pages swap their addresses", async () => {
    const slug = (page: string, s: string) =>
      env.change([{ op: "set_page", page, locale: "en", fields: { slug: s } }]);
    await slug(env.about.id, "free");
    const { step } = await env.change([rename("x")]);
    await applySiteDraft(env.deps, owner, step);
    const again = await slug(env.home.id, "about");
    await applySiteDraft(env.deps, owner, again.step);
    expect((await getPage(env.deps, owner, env.home.id)).translations[0]?.slug).toBe("about");
  });

  it("is refused for the AI, for a role without the right and with nothing to apply", async () => {
    await expect(applySiteDraft(env.deps, owner, NEW)).rejects.toMatchObject({
      code: "conflict",
      message: "There are no changes to apply",
    });
    const { step } = await env.change([rename("About us")], ai);
    for (const actor of [ai, as("editor"), as("author")]) {
      await expect(applySiteDraft(env.deps, actor, step)).rejects.toMatchObject({ code: "forbidden" });
    }
    expect((await getSiteDraft(env.deps, as("editor"))).canApply).toBe(false);
  });

  it("is all or nothing: an unseen step or a post that took the address writes nothing", async () => {
    const { step } = await env.change([newPage("updates")]);
    await env.change([{ op: "set_look", look: { accent: "#112233" } }], ai);
    const live = await liveSite();
    await expect(applySiteDraft(env.deps, owner, step)).rejects.toMatchObject({ code: "conflict" });
    await createPost(env.deps, owner, {
      translations: [{ locale: "en", title: "Updates", slug: "updates", body: { type: "doc", content: [] } }],
    });
    const newest = (await getSiteDraft(env.deps, owner)).steps[0]?.id ?? "";
    await expect(applySiteDraft(env.deps, owner, newest)).rejects.toMatchObject({ code: "conflict" });
    expect(await liveSite()).toEqual(live);
    expect((await getSiteDraft(env.deps, owner)).parts).toHaveLength(2);
  });

  it("names a live part that changed meanwhile: keep mine, or throw it away", async () => {
    await env.change([rename("Mine"), { op: "set_look", look: { accent: "#112233" } }]);
    env.advance(1000);
    await updatePage(env.deps, owner, env.about.id, { translations: env.about.translations });
    const view = await getSiteDraft(env.deps, owner);
    expect(view.parts.filter((p) => p.liveChanged).map((p) => p.key)).toEqual([about]);
    await expect(applySiteDraft(env.deps, owner, view.steps[0]?.id ?? "")).rejects.toMatchObject({
      code: "conflict",
      fields: { [about]: ["Changed meanwhile"] },
    });
    await expect(keepMySiteChange(env.deps, ai, about)).rejects.toMatchObject({ code: "forbidden" });
    await keepMySiteChange(env.deps, owner, about);
    const kept = (await getSiteDraft(env.deps, owner)).steps[0]?.id ?? "";
    await applySiteDraft(env.deps, owner, kept);
    expect((await getPage(env.deps, owner, env.about.id)).translations[0]?.title).toBe("Mine");
  });

  it("never removes a page that became the front page meanwhile", async () => {
    await env.change([{ op: "remove_page", page: env.about.id }]);
    env.advance(1000);
    await setHomePage(env.deps, owner, env.about.id);
    await keepMySiteChange(env.deps, owner, about);
    const step = (await getSiteDraft(env.deps, owner)).steps[0]?.id ?? "";
    await expect(applySiteDraft(env.deps, owner, step)).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("go back", () => {
  it("puts the website before an Apply into the preview; applied, the live site is as before", async () => {
    const live = await liveSite();
    const { step } = await changeAll();
    env.advance(1000);
    const { applied } = await applySiteDraft(env.deps, owner, step);
    env.advance(1000);
    // A second Apply on the same part: going back to before the first one takes the older value.
    const second = await env.change([{ op: "set_look", look: { accent: "#445566" } }]);
    await applySiteDraft(env.deps, owner, second.step);
    env.advance(1000);

    await expect(goBackToBefore(env.deps, ai, applied)).rejects.toMatchObject({ code: "forbidden" });
    const back = await goBackToBefore(env.deps, owner, applied);
    expect((await getSiteDraft(env.deps, owner)).steps[0]?.label).toBe("Back to the website before");
    await applySiteDraft(env.deps, owner, back.step);
    expect(await liveSite()).toEqual(live);
    expect((await getPage(env.deps, owner, NEW)).trashedAt).not.toBeNull();
  });

  it("a page that came back can be changed again", async () => {
    const heading = (value: string) => ({
      op: "set_section" as const,
      page: env.home.id,
      section: blockId(10),
      path: "data.heading",
      value,
    });
    const { step } = await env.change([heading("New")]);
    const { applied } = await applySiteDraft(env.deps, owner, step);
    env.advance(1000);
    await goBackToBefore(env.deps, owner, applied);
    await expect(env.change([heading("Newer")])).resolves.toBeTruthy();
  });

  it("can be undone, and keeps the last 5 versions", async () => {
    let first = "";
    for (let n = 0; n < 6; n++) {
      const { step } = await env.change([rename(`Name ${n}`)]);
      const { applied } = await applySiteDraft(env.deps, owner, step);
      first ||= applied;
      env.advance(1000);
    }
    const { applied } = await getSiteDraft(env.deps, owner);
    expect(applied).toHaveLength(5);
    await expect(goBackToBefore(env.deps, owner, first)).rejects.toMatchObject({ code: "not_found" });
    const { step } = await goBackToBefore(env.deps, owner, applied[0]?.id ?? "");
    expect((await env.read<PagePart>(about)).translations[0]?.title).toBe("Name 4");
    await undoSiteChange(env.deps, owner, step);
    await expect(throwAwaySiteChanges(env.deps, owner)).rejects.toMatchObject({ code: "conflict" });
  });
});
