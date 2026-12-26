import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { startSite } from "./site.mjs";

const ENTRIES = 60;
/** One entry each second, "Idea 1" the oldest. */
const seedRow = (_, i) => {
  const at = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
  return `('01J${String(i).padStart(23, "0")}', '{"headline":"Idea ${i + 1}","email":"idea${i + 1}@example.test"}', 'x', '${at}')`;
};
const SEED = `INSERT INTO desk_ideas (id, data, ip_hash, created_at)
VALUES ${Array.from({ length: ENTRIES }, seedRow).join(", ")}`;
const TABLE = `CREATE TABLE desk_ideas (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new')`;

const desk = definePlugin({
  id: "desk",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Desk", what: "Story ideas.", adds: "an ideas inbox.", icon: "inbox" },
  permissions: [],
  migrations: [{ id: "0001_ideas", sql: `${TABLE};\n--> statement-breakpoint\n${SEED};` }],
  setup(ctx) {
    ctx.forms.public({
      name: "idea",
      fields: { safeParse: (data) => ({ success: true, data }) },
      table: "desk_ideas",
      inbox: {
        label: "Story ideas",
        permission: "posts:read",
        statuses: ["new", "used"],
        fields: [
          { key: "headline", label: "Headline", kind: "text" },
          { key: "email", label: "Email", kind: "text" },
        ],
      },
    });
  },
});

let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([desk]) });
  await env.signedInSite();
  await env.api("PUT", "plugins/desk", { on: true });
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const rows = () => env.page.locator("tbody tr").count();

test("an inbox shows its older entries with Show more, one status at a time", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "Story ideas" }).click();
  await button("Idea 60").waitFor();
  assert.equal(await rows(), 50);

  await button("Show more").click();
  await button("Idea 1").click();
  assert.equal(await rows(), ENTRIES);
  assert.equal(await button("Show more").count(), 0);

  assert.equal(
    await page.getByRole("link", { name: "idea1@example.test" }).getAttribute("href"),
    "mailto:idea1@example.test",
  );

  await button("Mark as Used").click();
  await button("Mark as New").waitFor();
  assert.equal(await rows(), ENTRIES - 1, "it left the list of new entries");

  await button("Used").click();
  await button("Idea 1").waitFor();
  assert.equal(await rows(), 1);
});
