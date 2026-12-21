import { createPost, savePostPluginFields, transitionPost } from "@pagewell/core";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { doc, type TestSite, testSite } from "./public.test-utils.js";

// Per-locale plugin post fields on live pages (ADR 0059): each page's JSON-LD gets its own language's
// value, and a language without one gets none.

const noteSchema = {
  safeParse: (v: unknown) => {
    const note = (v as { note?: unknown } | null)?.note;
    return typeof note === "string"
      ? { success: true as const, data: { note } }
      : { success: false as const, error: { issues: [{ path: ["note"], message: "Required" }] } };
  },
};

const plugins = createPluginRegistry([
  definePlugin({
    id: "langnote",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Notes", what: "A note per language.", adds: "post fields.", icon: "grid" },
    permissions: [],
    setup(ctx) {
      ctx.structuredData.posts(({ fields }) => ({
        "@type": "NewsArticle",
        ...(typeof fields?.note === "string" && { correction: fields.note }),
      }));
      ctx.postFields.add({
        label: "Corrections",
        description: "What was fixed, in each language.",
        schema: noteSchema,
        fields: [{ key: "note", label: "Note", kind: "textarea" as const, maxLength: 200 }],
        perLocale: true,
      });
    },
  }),
]);

const ld = async (s: TestSite, path: string) => {
  const html = await (await s.call("GET", path)).text();
  const m = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  return m?.[1] ? JSON.parse(m[1]) : undefined;
};

/** A live post in an LTR and an RTL language, with these plugin fields saved. */
async function livePost(data: Record<string, { note: string }>) {
  const s = await testSite(["en", "fa"], { plugins });
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { langnote: "on" } } });
  const post = await createPost(s.deps, s.owner, {
    translations: [
      { locale: "en", title: "Storm", slug: "storm", body: doc("Rain.") },
      { locale: "fa", title: "طوفان", slug: "toofan", body: doc("باران.") },
    ],
  });
  await savePostPluginFields(s.deps, s.owner, post.id, "langnote", data);
  await transitionPost(s.deps, s.owner, post.id, { to: "published" });
  return s;
}

describe("public site: per-locale plugin post fields", () => {
  it("gives each language's page its own value in the structured data", async () => {
    const s = await livePost({ en: { note: "Date fixed." }, fa: { note: "تاریخ درست شد." } });
    expect(await ld(s, "/en/storm/")).toMatchObject({ "@type": "NewsArticle", correction: "Date fixed." });
    expect(await ld(s, "/fa/toofan/")).toMatchObject({
      "@type": "NewsArticle",
      correction: "تاریخ درست شد.",
    });
  });

  it("gives a language without a value none, never another language's", async () => {
    const s = await livePost({ en: { note: "Date fixed." } });
    const node = await ld(s, "/fa/toofan/");
    expect(node["@type"]).toBe("NewsArticle");
    expect(node).not.toHaveProperty("correction");
  });
});
