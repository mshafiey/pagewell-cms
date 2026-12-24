// A visitor sends a plugin's form from a page section: with a photo, and without their name.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { browserJpeg, startSite } from "./site.mjs";

const any = { safeParse: (data) => ({ success: true, data }) };
const form = {
  name: "tip",
  inputs: [
    { name: "what", label: "What happened?", kind: "textarea", required: true },
    { name: "name", label: "Your name", kind: "text" },
  ],
  photos: { label: "Photos", hint: "Up to 2", max: 2, maxBytes: 1024 * 1024 },
  anonymous: { label: "Send without my name", inputs: ["name"] },
  button: "Send tip",
  thanks: "Your tip was sent.",
  error: "Not sent.",
};
const desk = definePlugin({
  id: "desk",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Desk", what: "Reader tips.", adds: "a tip form.", icon: "inbox" },
  permissions: [],
  migrations: [
    {
      id: "0001_tips",
      sql: `CREATE TABLE desk_tips (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
        created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', photos TEXT)`,
    },
  ],
  setup(ctx) {
    ctx.blocks.add({
      name: "tip",
      label: "Tip form",
      description: "A form for reader tips.",
      fields: any,
      sample: {},
      template: `<section class="desk-tip">{{formHtml}}</section>`,
      form: () => form,
    });
    ctx.forms.public({
      name: "tip",
      fields: any,
      table: "desk_tips",
      photos: { max: 2, maxBytes: 1024 * 1024, permission: "posts:read" },
      inbox: {
        label: "Reader tips",
        permission: "posts:read",
        statuses: ["new", "used"],
        fields: [
          { key: "what", label: "What", kind: "text" },
          { key: "name", label: "Name", kind: "text" },
        ],
      },
    });
  },
});

let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([desk]) });
  await env.signedInSite();
  await env.useStarterTheme();
  await env.api("PUT", "plugins/desk", { on: true });
});
after(() => env?.close());

test("a tip with a photo and no name reaches the inbox", async () => {
  const { page } = env;
  const section = { id: "01JC0000000000000000000E01", type: "desk-tip", data: {} };
  const translations = [{ locale: "en", title: "Tips", slug: "tips", blocks: [section] }];
  const { id } = await env.api("POST", "pages", { translations });
  await env.api("POST", `pages/${id}/transition`, { to: "published" });

  await page.goto(`${env.origin}/en/tips/`);
  await page.getByLabel("What happened?").fill("The bridge is closed");
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Send without my name").check();
  await page.getByLabel("Your name").waitFor({ state: "hidden" });
  const photo = { name: "bridge.jpg", mimeType: "image/jpeg", buffer: await browserJpeg(page) };
  await page.getByLabel("Photos").setInputFiles([photo, photo, photo]);
  await page.getByRole("button", { name: "Send tip" }).click();
  await page.getByText("Not sent.").waitFor();
  await page.getByLabel("Photos").setInputFiles(photo);
  await page.getByRole("button", { name: "Send tip" }).click();
  await page.getByText("Your tip was sent.").waitFor();
  await page.getByLabel("Your name").waitFor();

  await page.goto(`${env.origin}/admin/apps/desk/inbox/tip`);
  await page.getByRole("button", { name: "The bridge is closed" }).click();
  const shown = page.locator('img[src*="/forms/tip/photos/"]');
  await shown.first().waitFor();
  assert.equal(await shown.count(), 1);
  assert.equal(await page.getByText("Sam", { exact: true }).count(), 0);
});
