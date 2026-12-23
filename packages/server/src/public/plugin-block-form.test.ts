import { createPage } from "@pagewell/core";
import {
  type BlockFormCall,
  createPluginRegistry,
  definePlugin,
  migratePlugins,
  type PluginFormView,
} from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { testSite } from "./public.test-utils.js";

// A plugin's visitor form in a section of a normal page (ADR 0093).

type Box = { form: string };
type Switches = { open: boolean; askEmail: boolean };
// Hand-written schemas: the server package has no zod.
const boxFields = {
  safeParse: (v: unknown) => {
    const form = (v as Partial<Box> | null)?.form;
    return typeof form === "string"
      ? { success: true as const, data: { form } }
      : { success: false as const, error: { issues: [{ path: ["form"], message: "Required" }] } };
  },
};
const settings = {
  safeParse: (v: unknown) => {
    const { open = true, askEmail = false } = (v ?? {}) as Partial<Switches>;
    return { success: true as const, data: { open, askEmail } };
  },
};
const tip = { safeParse: (v: unknown) => ({ success: true as const, data: v as { email?: string } }) };

function tipForm({ data, locale }: BlockFormCall<Box>): PluginFormView | null {
  if (data.form === "none") return null;
  if (data.form === "broken") throw new Error("broken");
  return {
    name: data.form,
    inputs: [
      { name: "what", label: "What <b>happened</b>?", kind: "textarea", required: true },
      { name: "email", label: "Your email", kind: "email" },
    ],
    hidden: { locale },
    button: "Send",
    thanks: "Thank you",
    error: "Could not send",
  };
}

const plugins = createPluginRegistry([
  definePlugin({
    id: "tips",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Tips", what: "Reader tips.", adds: "a tip form.", icon: "grid" },
    permissions: [],
    settings,
    migrations: [
      {
        id: "0001_tips",
        sql: `CREATE TABLE tips_box (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
          created_at TEXT NOT NULL);`,
      },
    ],
    setup(ctx) {
      // The block comes first on purpose: its form is looked up when a page is drawn.
      ctx.blocks.add<Box>({
        name: "box",
        label: "Tip form",
        description: "A form for reader tips.",
        fields: boxFields,
        sample: { form: "tip" },
        template: `<section class="tips-box">{{formHtml}}</section>`,
        load: { adds: "nothing", run: async () => ({ formHtml: "<script>bad()</script>" }) },
        form: tipForm,
      });
      ctx.forms.public({
        name: "tip",
        fields: tip,
        table: "tips_box",
        enabledBy: "open",
        fieldsEnabledBy: { email: "askEmail" },
      });
    },
  }),
]);

async function pageWith(form: string, own: Partial<Switches> = {}, on = true) {
  const s = await testSite(["en"], { plugins });
  await migratePlugins(s.platform.db, plugins);
  const blocks = [{ id: s.deps.ids.newId(), type: "tips-box", data: { form } }];
  const translations = [{ locale: "en" as const, title: "Contact", slug: "contact", blocks }];
  await createPage(s.deps, s.owner, { translations }, { publish: true });
  const { cookie } = s;
  if (on) await s.call("PUT", "/api/admin/settings", { cookie, body: { plugins: { tips: "on" } } });
  if (on) await s.call("PUT", "/api/admin/plugins/tips/settings", { cookie, body: own });
  return { ...s, html: await (await s.call("GET", "/en/contact/")).text() };
}

const EMPTY = `<section class="tips-box"></section>`;

describe("public site: a plugin form in a page section", () => {
  it("draws the form with the core guards, sending to the plugin's own form", async () => {
    const { html } = await pageWith("tip", { askEmail: true });
    expect(html).toContain('action="/api/public/plugins/tips/forms/tip" data-pw-form="plugin"');
    expect(html).toContain('<input type="hidden" name="field-locale" value="en" data-field="locale">');
    expect(html).toContain("What &lt;b&gt;happened&lt;/b&gt;?");
    expect(html).toContain('data-field="email"');
    expect(html).toContain('name="website"');
    expect(html).not.toContain("bad()");
  });

  it("leaves out a field whose setting is off, and the core takes what is left", async () => {
    const { html, call } = await pageWith("tip");
    expect(html).toContain('data-field="what"');
    expect(html).not.toContain('data-field="email"');
    const body = { fields: { what: "News", locale: "en" }, captchaToken: "pass", website: "" };
    expect((await call("POST", "/api/public/plugins/tips/forms/tip", { body })).status).toBe(201);
  });

  it("shows no form while its setting is off or the plugin gives none", async () => {
    expect((await pageWith("tip", { open: false })).html).toContain(EMPTY);
    expect((await pageWith("none")).html).toContain(EMPTY);
  });

  it("keeps the page when the form fails or is no form of the plugin", async () => {
    expect((await pageWith("broken")).html).toContain(EMPTY);
    expect((await pageWith("other")).html).toContain(EMPTY);
  });

  it("draws nothing while the plugin is off", async () => {
    expect((await pageWith("tip", {}, false)).html).not.toContain("tips-box");
  });
});
