// The forms the admin draws for an app: one of every kind of input, on an item and in the settings.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, test } from "node:test";
import { createPluginRegistry } from "../packages/core/dist/plugins/index.js";
import { definePlugin, screenFields } from "../packages/plugin-sdk/dist/index.js";
import { startSite } from "./site.mjs";

const { z } = createRequire(new URL("../packages/plugin-sdk/package.json", import.meta.url))("zod");

const Tour = z.strictObject({
  title: z.string().trim().min(1).max(100),
  text: z.string().trim().max(2000).optional(),
  hours: z.number().optional(),
  guided: z.boolean(),
  level: z.enum(["Easy", "Hard"]).optional(),
  stops: z.array(z.string()).optional(),
  sizes: z.array(z.number()).optional(),
  days: z.array(z.enum(["Monday", "Tuesday", "Friday"])).optional(),
  start: z.strictObject({ place: z.string().max(100).optional(), indoors: z.boolean() }).optional(),
});
const Settings = z.strictObject({
  days: z.number().int().max(365).default(90),
  open: z.boolean().default(true),
});

const tours = definePlugin({
  id: "tours",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Tours", what: "Guided tours.", adds: "a list of tours.", icon: "bike" },
  permissions: [
    { permission: "tours:edit", roles: ["owner"] },
    { permission: "tours:publish", roles: ["owner"] },
  ],
  settings: Settings,
  settingsFields: screenFields(Settings, { days: "Keep for (days)", open: "Open for guests" }),
  setup(ctx) {
    const def = { name: "tour", label: "Tours", fields: Tour, edit: "tours:edit", publish: "tours:publish" };
    const type = ctx.contentTypes.register(def);
    ctx.screens.add({ name: "tours", label: "Tours", type, fields: screenFields(Tour) });
  },
});

let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([tours]) });
  await env.signedInSite();
  await env.api("PUT", "plugins/tours", { on: true });
});
after(() => env?.close());

const field = (label) => env.page.getByLabel(label);
const save = (name) => env.page.getByRole("button", { name, exact: true }).click();

test("an item saves every kind of input, and shows it again", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/apps/tours/tours/new`);
  await field("Address").fill("old-town");
  await field("Title").fill("Old town");
  await field("Text").fill("First line\nSecond line");
  await field("Hours").fill("2.5");
  await field("Level").selectOption("Hard");
  await field("Stops").fill("Gate\n\nMarket");
  await field("Sizes").fill("5\n10");
  // Ticks keep the order of the choices, whatever is ticked first.
  // Both at the same moment: the second must not undo the first.
  await page.evaluate(() => {
    const boxes = [...document.querySelectorAll("label")];
    for (const day of ["Friday", "Monday"]) boxes.find((l) => l.textContent.trim() === day).click();
  });
  await field("Place").fill("At the gate");
  await save("Save draft");
  await page.getByText("Saved as a draft.").waitFor();

  await page.waitForURL(/tours\/[0-9A-Z]{26}$/);
  await page.reload();
  await field("Title").waitFor();
  assert.equal(await field("Hours").inputValue(), "2.5");
  assert.equal(await field("Level").inputValue(), "Hard");
  assert.equal(await field("Stops").inputValue(), "Gate\nMarket");
  assert.equal(await field("Sizes").inputValue(), "5\n10");
  assert.deepEqual(await Promise.all(["Monday", "Tuesday", "Friday"].map((day) => field(day).isChecked())), [
    true,
    false,
    true,
  ]);

  // An emptied group, list and choice go away; an unticked box saves as "no".
  await field("Place").fill("");
  await field("Stops").fill("");
  await field("Level").selectOption("");
  await field("Friday").uncheck();
  await save("Save draft");
  await page.getByText("Saved as a draft.").waitFor();
  const id = page.url().split("/").at(-1);
  const { data } = await env.api("GET", `plugins/tours/screens/tours/items/${id}`);
  assert.deepEqual(data, {
    title: "Old town",
    text: "First line\nSecond line",
    hours: 2.5,
    guided: false,
    sizes: [5, 10],
    days: ["Monday"],
  });
});

test("the settings save, and an emptied number goes back to the app's own value", async () => {
  await env.page.goto(`${env.origin}/admin/apps/tours/settings`);
  await field("Keep for (days)").fill("30");
  await field("Open for guests").uncheck();
  await save("Save");
  await env.page.getByText("Saved. The change applies now.").waitFor();
  assert.equal(await field("Open for guests").isChecked(), false);
  await field("Keep for (days)").fill("");
  await save("Save");
  await env.page.waitForFunction(() => document.querySelector("input[type=number]")?.value === "90");
});
