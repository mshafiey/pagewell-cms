import type { PluginInfo } from "@pagewell/schemas";
import { expect, test } from "vitest";
import { mainNav, systemNav } from "./nav";

const app = {
  id: "recipes",
  about: { name: "Recipes", what: "", adds: "" },
  status: "on",
  screens: [{ name: "recipe", label: "Recipes" }],
  inboxes: [{ name: "idea", label: "Ideas" }],
  settings: [{ key: "x" }],
} as unknown as PluginInfo;

const paths = (role: string, apps: PluginInfo[] = []) =>
  [...mainNav(role, apps).flatMap((g) => g.items), ...systemNav(role, apps)].map((i) => i.path);

test("an owner gets every screen, an author only what they may use", () => {
  expect(paths("owner")).toContain("/settings/people");
  expect(paths("owner")).toContain("/apps");
  expect(paths("editor")).toContain("/settings/old-addresses");
  expect(paths("editor")).not.toContain("/settings/people");
  expect(paths("editor")).not.toContain("/apps");
  expect(paths("author")).toEqual([
    "/",
    "/approvals",
    "/posts",
    "/photos",
    "/lists",
    "/edit",
    "/business",
    "/connect-ai",
  ]);
});

test("the apps that are on add their screens, inboxes and settings", () => {
  const all = paths("owner", [app]);
  expect(all).toContain("/apps/recipes/recipe");
  expect(all).toContain("/apps/recipes/inbox/idea");
  expect(all).toContain("/apps/recipes/settings");
});

test("no address is in the menu twice", () => {
  const all = paths("owner", [app]);
  expect(new Set(all).size).toBe(all.length);
});
