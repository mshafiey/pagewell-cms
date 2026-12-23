import {
  type ContentType,
  createPluginRegistry,
  definePlugin,
  migratePlugins,
  type PluginFormView,
  publishItem,
  saveItemDraft,
} from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { testSite } from "./public.test-utils.js";

// A plugin's visitor form on its item page (ADR 0087).

type Work = { title: string; form?: string };
// Hand-written schemas: the server package has no zod.
const fields = {
  safeParse: (v: unknown) => {
    const { title, form } = (v ?? {}) as Partial<Work>;
    return typeof title === "string"
      ? { success: true as const, data: { title, ...(typeof form === "string" && { form }) } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
};
const enquiry = {
  safeParse: (v: unknown) => ({ success: true as const, data: v as Record<string, unknown> }),
};

/** The form a work's page shows; `name` picks the plugin's form (a wrong one draws none). */
const formOf = (slug: string, name: string): PluginFormView => ({
  name,
  inputs: [
    { name: "name", label: "Your name", kind: "text", required: true, maxLength: 100 },
    { name: "kind", label: "About", kind: "choice", choices: [{ value: "question", label: "A question" }] },
    { name: "consent", label: "You may <b>answer</b> me", kind: "check", required: true },
  ],
  hidden: { artwork: slug, locale: "en" },
  button: "Send",
  thanks: "Thank you",
  error: "Could not send",
});

let work: ContentType<Work> | undefined;
const plugins = createPluginRegistry([
  definePlugin({
    id: "studio",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Studio", what: "Works.", adds: "work pages and an enquiry form.", icon: "grid" },
    permissions: [
      { permission: "studio:edit", roles: ["owner"] },
      { permission: "studio:publish", roles: ["owner"] },
    ],
    migrations: [
      {
        id: "0001_enquiries",
        sql: `CREATE TABLE studio_enquiries (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
          created_at TEXT NOT NULL);`,
      },
    ],
    setup(ctx) {
      ctx.forms.public({ name: "enquiry", fields: enquiry, table: "studio_enquiries" });
      work = ctx.contentTypes.register({
        name: "work",
        label: "Works",
        fields,
        edit: "studio:edit",
        publish: "studio:publish",
        page: {
          base: "works",
          view: ({ item }) => ({
            title: item.data.title,
            description: `The work ${item.data.title}`,
            data: { title: item.data.title, formHtml: "<script>bad()</script>" },
            ...(item.data.form && { form: formOf(item.slug, item.data.form) }),
          }),
          template: `<article><h1>{{item.title}}</h1>{{item.formHtml}}</article>`,
        },
      });
    },
  }),
]);

async function studio(form?: string) {
  const s = await testSite(["en"], { plugins });
  await migratePlugins(s.platform.db, plugins);
  await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { studio: "on" } } });
  const type = work as ContentType<Work>;
  const made = await saveItemDraft(s.deps, s.owner, type, {
    locale: "en",
    slug: "dawn",
    data: { title: "Dawn", ...(form && { form }) },
  });
  await publishItem(s.deps, s.owner, type, made.id);
  return { ...s, html: async () => (await s.call("GET", "/en/works/dawn/")).text() };
}

describe("public site: a plugin form on an item page", () => {
  it("draws the plugin's form with the core guards, sending to the plugin's own form", async () => {
    const html = await (await studio("enquiry")).html();
    expect(html).toContain('action="/api/public/plugins/studio/forms/enquiry" data-pw-form="plugin"');
    expect(html).toContain('<input type="hidden" name="field-artwork" value="dawn" data-field="artwork">');
    expect(html).toContain('name="field-name" data-field="name" required maxlength="100"');
    expect(html).toContain('<option value="question">A question</option>');
    expect(html).toContain("You may &lt;b&gt;answer&lt;/b&gt; me");
    expect(html).toContain('name="website"');
    expect(html).toContain('<script defer src="/forms.js"></script>');
    expect(html).not.toContain("bad()");
  });

  it("draws no form for a name the plugin has no form of, and none when the view gives none", async () => {
    expect(await (await studio("other")).html()).not.toContain(`data-pw-form="plugin"`);
    expect(await (await studio()).html()).not.toContain(`data-pw-form="plugin"`);
  });

  it("takes what the drawn form sends", async () => {
    const s = await studio("enquiry");
    const body = {
      fields: { artwork: "dawn", name: "Sam", consent: true },
      captchaToken: "pass",
      website: "",
    };
    const res = await s.call("POST", "/api/public/plugins/studio/forms/enquiry", { body });
    expect(res.status).toBe(201);
  });
});
