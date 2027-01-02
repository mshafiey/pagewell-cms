import { createPage, createPost, transitionPost } from "@pagewell/core";
import { media } from "@pagewell/core/db";
import { BLOCK_LOAD_READS, createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { addCategory, addPost, doc, type TestSite, testSite } from "./public.test-utils.js";

// Block-data loaders (ADR 0047): a plugin section reads published posts when its page is drawn.

type Topic = { topicId: string; spare?: string };
// A hand-written schema (the server package has no zod): keeps `topicId` and `spare`.
const fields = {
  safeParse: (v: unknown) => {
    const { topicId, spare } = (v ?? {}) as { topicId?: unknown; spare?: unknown };
    return typeof topicId === "string"
      ? { success: true as const, data: { topicId, ...(typeof spare === "string" && { spare }) } }
      : { success: false as const, error: { issues: [{ path: ["topicId"], message: "Required" }] } };
  },
};

const leadFields = {
  safeParse: (v: unknown) => {
    const postId = (v as { postId?: unknown } | null)?.postId;
    return typeof postId === "string"
      ? { success: true as const, data: { postId } }
      : { success: false as const, error: { issues: [{ path: ["postId"], message: "Required" }] } };
  },
};

let loads = 0;
const desk = definePlugin({
  id: "desk",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Desk", what: "Sections of posts.", adds: "a topic section.", icon: "grid" },
  permissions: [],
  setup(ctx) {
    ctx.blocks.add<Topic>({
      name: "topic",
      label: "Topic",
      description: "The newest posts of one topic.",
      fields,
      sample: { topicId: "01J000000000000000000000C1" },
      template: `<section class="desk-topic">{{#posts}}<a href="{{url}}">{{title}}</a>{{/posts}}{{note}}</section>`,
      load: {
        adds: "posts: the newest posts of the topic (title, url, date, photo)",
        async run({ data, read }) {
          loads++;
          if (data.spare === "greedy") for (let i = 0; i < BLOCK_LOAD_READS; i++) await read.posts();
          const featured = data.spare === "featured";
          const posts = await read.posts(
            featured ? { featured, limit: 2 } : { categoryId: data.topicId, limit: 2 },
          );
          return { posts, note: "<b>loaded</b>", noteHtml: "<b>raw</b>" };
        },
      },
    });
    ctx.blocks.add<{ postId: string }>({
      name: "lead",
      label: "Lead",
      description: "A story the editor picked, with the newest of its topic.",
      fields: leadFields,
      sample: { postId: "01J000000000000000000000C2" },
      template: `<section class="desk-lead">{{#lead}}<h2>{{title}}</h2>{{#photo}}{{>pw.picture}}{{/photo}}{{/lead}}{{#more}}<i>{{title}}</i>{{/more}}</section>`,
      load: {
        adds: "lead: the picked post; more: the newest of its topic",
        async run({ data, read }) {
          const [lead] = await read.postsByIds([data.postId, "01J000000000000000000000Z9"]);
          const topic = lead?.category?.id ?? "";
          const more = (await read.postsByCategory([topic], 1))[topic] ?? [];
          return { lead, more };
        },
      },
    });
  },
});
const plugins = createPluginRegistry([desk]);

async function frontPage(sections: Topic[], on = true) {
  const s = await testSite(["en"], { plugins });
  const topic = await addCategory(s, "en", "world");
  for (const n of [1, 2, 3])
    await addPost(s, "en", `world-${n}`, { title: `World ${n}`, categoryId: topic.id });
  await addPost(s, "en", "world-draft", { title: "Secret draft", categoryId: topic.id, draft: true });
  await addPost(s, "en", "elsewhere", { title: "Elsewhere" });
  const blocks = sections.map((d) => ({
    id: s.deps.ids.newId(),
    type: "desk-topic",
    data: { ...d, topicId: d.topicId || topic.id },
  }));
  await createPage(
    s.deps,
    s.owner,
    { translations: [{ locale: "en", title: "Front", slug: "front", blocks }] },
    { publish: true },
  );
  if (on) await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { desk: "on" } } });
  return s;
}

const draw = async (s: TestSite) => (await s.call("GET", "/en/front/")).text();

describe("public site: block-data loaders", () => {
  it("shows the newest published posts of the section's topic, never a draft, text escaped", async () => {
    const html = await draw(await frontPage([{ topicId: "" }]));
    expect(html).toContain(
      '<a href="/en/world-3/">World 3</a><a href="/en/world-2/">World 2</a>&lt;b&gt;loaded&lt;/b&gt;',
    );
    expect(html).not.toContain("World 1</a>");
    expect(html).not.toContain("Secret draft");
    expect(html).not.toContain("Elsewhere");
    expect(html).not.toContain("<b>raw</b>");
  });

  it("gives a section that asks for featured posts only the published ones", async () => {
    const s = await frontPage([{ topicId: "", spare: "featured" }]);
    await addPost(s, "en", "star", { title: "Star", featured: true });
    await addPost(s, "en", "star-draft", { title: "Star draft", featured: true, draft: true });
    const html = await draw(s);
    expect(html).toContain('<section class="desk-topic"><a href="/en/star/">Star</a>&lt;b&gt;');
    expect(html).not.toContain("Star draft");
  });

  it("does not run the loader while the plugin is off", async () => {
    const s = await frontPage([{ topicId: "" }], false);
    loads = 0;
    await draw(s);
    expect(loads).toBe(0);
  });

  it("keeps a page's reads within the budget: a greedy loader spends them and the sections keep only their own fields", async () => {
    const s = await frontPage([{ topicId: "", spare: "greedy" }, { topicId: "" }]);
    s.platform.queries.length = 0;
    const html = await draw(s);
    expect(html.match(/<section class="desk-topic"><\/section>/g)?.length).toBe(2);
    expect(s.platform.queries.length).toBeLessThan(30);
  });

  it("reads every section's posts within the page's query budget", async () => {
    const s = await frontPage([{ topicId: "" }, { topicId: "" }, { topicId: "" }]);
    s.platform.queries.length = 0;
    const html = await draw(s);
    expect(html.match(/World 3/g)?.length).toBe(3);
    expect(s.platform.queries.length).toBeLessThan(30);
  });

  it("shows a picked post with its cover photo and the newest of its topic", async () => {
    const s = await frontPage([]);
    const [file] = await s.deps.db
      .insert(media)
      .values({
        id: s.deps.ids.newId(),
        key: "media/2026/12/cover.webp",
        filename: "cover.webp",
        mimeType: "image/webp",
        size: 10,
        width: 800,
        height: 600,
        uploadedBy: s.owner.type === "user" ? s.owner.userId : "",
        createdAt: s.platform.clock.now(),
      })
      .returning();
    const cats = await addCategory(s, "en", "sport");
    const picked = await createPost(s.deps, s.owner, {
      categoryId: cats.id,
      coverMediaId: file?.id ?? null,
      translations: [{ locale: "en", title: "Picked story", slug: "picked", summary: "S", body: doc("x") }],
    });
    await transitionPost(s.deps, s.owner, picked.id, { to: "published" });
    await addPost(s, "en", "sport-new", { title: "Sport newest", categoryId: cats.id });
    const blocks = [{ id: s.deps.ids.newId(), type: "desk-lead", data: { postId: picked.id } }];
    await createPage(
      s.deps,
      s.owner,
      { translations: [{ locale: "en", title: "Lead", slug: "lead", blocks }] },
      { publish: true },
    );
    const html = await (await s.call("GET", "/en/lead/")).text();
    expect(html).toContain('<h2>Picked story</h2><img src="/media/2026/12/cover.webp"');
    expect(html).toContain("<i>Sport newest</i>");
  });
});
