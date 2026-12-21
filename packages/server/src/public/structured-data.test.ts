import { applySiteDraft, changeSite, getSitePart, savePostPluginFields } from "@pagewell/core";
import { media } from "@pagewell/core/db";
import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { addPost, type TestSite, testSite } from "./public.test-utils.js";

// Plugins' schema.org data on live pages: core posts and their own item pages.

type Work = { title: string; medium: string };
const fields = {
  safeParse: (v: unknown) => {
    const { title, medium } = (v ?? {}) as Partial<Work>;
    return typeof title === "string" && typeof medium === "string"
      ? { success: true as const, data: { title, medium } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
};

const noteSchema = {
  safeParse: (v: unknown) => {
    const { note, mediaId } = (v ?? {}) as { note?: unknown; mediaId?: unknown };
    return typeof note === "string"
      ? { success: true as const, data: { note, ...(typeof mediaId === "string" && { mediaId }) } }
      : { success: false as const, error: { issues: [{ path: ["note"], message: "Required" }] } };
  },
};

const noteTheme = {
  "layout.html": "<main>{{>body}}</main>",
  "page.html": "<h1>{{page.title}}</h1>",
  "post.html":
    '{{#post.fields.press}}<p class="note">{{note}}{{#photo}}{{>pw.picture}}{{/photo}}</p>{{/post.fields.press}}',
  "category.html": "<h1>{{category.name}}</h1>",
  "search.html": "{{>pw.search}}",
  "not-found.html": "<p>Not here</p>",
  "theme.css": "body{margin:0}",
};

let work: ContentType<Work> | undefined;
let postMode: "news" | "throws" | "bad" = "news";
const plugins = createPluginRegistry([
  definePlugin({
    id: "press",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Press", what: "News and works.", adds: "structured data.", icon: "grid" },
    permissions: [
      { permission: "press:edit", roles: ["owner", "editor"] },
      { permission: "press:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      ctx.structuredData.posts(({ post, url, fields: own }) => {
        if (postMode === "throws") throw new Error("broken");
        if (postMode === "bad") return { "@type": "NewsArticle", url: "javascript:alert(1)" };
        return {
          "@type": "NewsArticle",
          articleSection: post.categorySlug ?? "none",
          mainEntityOfPage: url,
          ...(typeof own?.note === "string" && { correction: own.note }),
        };
      });
      ctx.postFields.add({
        label: "Corrections",
        description: "What was fixed.",
        schema: noteSchema,
        fields: [{ key: "note", label: "Note", kind: "textarea" as const, maxLength: 200 }],
      });
      work = ctx.contentTypes.register({
        name: "work",
        label: "Works",
        fields,
        edit: "press:edit",
        publish: "press:publish",
        page: {
          base: "works",
          view: ({ item }) => ({ title: item.data.title, data: { title: item.data.title } }),
          template: "<h1>{{item.title}}</h1>",
          structuredData: ({ item }) => ({ "@type": "VisualArtwork", artMedium: item.data.medium }),
        },
      });
    },
  }),
]);

const ld = async (s: TestSite, path: string) => {
  const html = await (await s.call("GET", path)).text();
  const m = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  return m?.[1] ? JSON.parse(m[1]) : undefined;
};

async function pressSite(on = true) {
  const s = await testSite(["en", "fa"], { plugins });
  if (on)
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { press: "on" } } });
  return s;
}

describe("public site: plugin structured data", () => {
  it("turns a live post's Article into the plugin's NewsArticle, core's facts kept", async () => {
    postMode = "news";
    const s = await pressSite();
    await addPost(s, "en", "storm", { title: "Storm" });
    expect(await ld(s, "/en/storm/")).toMatchObject({
      "@type": "NewsArticle",
      headline: "Storm",
      articleSection: "none",
      mainEntityOfPage: expect.stringMatching(/\/en\/storm\/$/),
    });
  });

  it("gives the plugin its fields of the live post for a corrections note", async () => {
    postMode = "news";
    const s = await pressSite();
    const post = await addPost(s, "fa", "flood", { title: "سیل" });
    await savePostPluginFields(s.deps, s.owner, post.id, "press", { note: "تاریخ درست شد." });
    expect(await ld(s, "/fa/flood/")).toMatchObject({ "@type": "NewsArticle", correction: "تاریخ درست شد." });
  });

  it("draws the fields and their photo in the theme, and a new save draws the page again", async () => {
    const s = await pressSite();
    const post = await addPost(s, "en", "fixed", { title: "Fixed" });
    const [file] = await s.deps.db
      .insert(media)
      .values({
        id: s.deps.ids.newId(),
        key: "media/2026/12/proof.webp",
        filename: "proof.webp",
        mimeType: "image/webp",
        size: 10,
        uploadedBy: s.owner.type === "user" ? s.owner.userId : "",
        createdAt: s.platform.clock.now(),
      })
      .returning();
    const changed: unknown[] = [];
    s.deps.hooks.on("site:changed", async (e) => void changed.push(e));
    const body = { note: "Name fixed.", mediaId: file?.id };
    await savePostPluginFields(s.deps, s.owner, post.id, "press", body);
    expect(changed).toHaveLength(1);
    const rev = (await getSitePart(s.deps, s.owner, "theme").catch(() => null))?.rev ?? "";
    const { step } = await changeSite(s.deps, s.owner, {
      changes: [{ op: "set_theme", theme: { name: "Notes", files: noteTheme } }],
      seen: { theme: rev },
    });
    await applySiteDraft(s.deps, s.owner, step);
    const html = await (await s.call("GET", "/en/fixed/")).text();
    expect(html).toContain('<p class="note">Name fixed.<img src="/media/2026/12/proof.webp"');
  });

  it("keeps core's Article while the plugin is off, and when its node throws or does not fit", async () => {
    const off = await pressSite(false);
    await addPost(off, "en", "calm", { title: "Calm" });
    expect((await ld(off, "/en/calm/"))["@type"]).toBe("Article");
    for (const mode of ["throws", "bad"] as const) {
      postMode = mode;
      const s = await pressSite();
      await addPost(s, "en", `p-${mode}`);
      const node = await ld(s, `/en/p-${mode}/`);
      expect(node["@type"]).toBe("Article");
      expect(JSON.stringify(node)).not.toContain("javascript");
    }
    postMode = "news";
  });

  it("gives a plugin item page the type's node", async () => {
    const s = await pressSite();
    const made = await saveItemDraft(s.deps, s.owner, work as ContentType<Work>, {
      locale: "fa",
      slug: "sea",
      data: { title: "دریا", medium: "رنگ روغن" },
    });
    await publishItem(s.deps, s.owner, work as ContentType<Work>, made.id);
    expect(await ld(s, "/fa/works/sea/")).toMatchObject({
      "@type": "VisualArtwork",
      headline: "دریا",
      artMedium: "رنگ روغن",
    });
  });
});
