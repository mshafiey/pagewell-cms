import type { PluginInfo } from "@pagewell/schemas";
import { expect, test } from "vitest";
import { mainNav, phoneBar, systemNav } from "./nav";

const app = {
  id: "recipes",
  about: { name: "Recipes", what: "", adds: "" },
  status: "on",
  screens: [{ name: "recipe", label: "Recipes" }],
  inboxes: [{ name: "idea", label: "Ideas" }],
  settings: [{ key: "x" }],
  admin: [],
} as unknown as PluginInfo;

const paths = (role: string, apps: PluginInfo[] = []) =>
  [...mainNav(role, apps).flatMap((g) => g.items), ...systemNav(role, apps)].map((i) => i.path);

test("an owner gets every screen, an author only what they may use", () => {
  expect(paths("owner")).toContain("/users");
  expect(paths("owner")).toContain("/apps");
  expect(paths("editor")).toContain("/redirects");
  expect(paths("editor")).not.toContain("/users");
  expect(paths("editor")).not.toContain("/apps");
  expect(paths("author")).toEqual([
    "/",
    "/approvals",
    "/posts",
    "/media",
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

const drawn = {
  ...app,
  admin: [
    {
      name: "recipe",
      label: "Recipes",
      icon: "photo",
      group: "content",
      script: "a.js",
      phone: true,
      create: "New recipe",
    },
    { name: "look", label: "Look", icon: "no-such-icon", group: "site", script: "a.js" },
  ],
} as unknown as PluginInfo;

test("a page an app draws itself takes the place of the ready screen, in its part of the menu", () => {
  const [, content, site] = mainNav("owner", [drawn]);
  const recipe = { path: "/apps/recipes/recipe", label: "Recipes", icon: "photo" };
  expect(content?.items.filter((i) => i.path === recipe.path)).toEqual([recipe]);
  expect(site?.items).toContainEqual({ path: "/apps/recipes/look", label: "Look", icon: "list" });
});

test("a page with the name of an inbox takes its line in the menu, and no other app's", () => {
  const page = { name: "idea", label: "Messages", icon: "mail", group: "content", script: "a.js" };
  const own = { ...app, admin: [page] } as unknown as PluginInfo;
  const all = paths("owner", [own, { ...app, id: "other" }]);
  expect(all).toContain("/apps/recipes/idea");
  expect(all).not.toContain("/apps/recipes/inbox/idea");
  expect(all).toContain("/apps/other/inbox/idea");
});

test("the phone's bar has the tabs and the + button an app names, else posts", () => {
  const usual = phoneBar([app]);
  expect(usual.tabs.map((t) => t.path)).toEqual(["/", "/posts", "/edit"]);
  expect([usual.all.label, usual.add.path]).toEqual(["More", "/posts/new"]);
  const own = phoneBar([drawn]);
  expect(own.tabs.map((t) => t.path)).toEqual(["/", "/apps/recipes/recipe"]);
  expect(own.all.label).toBe("Menu");
  expect(own.add).toMatchObject({ path: "/apps/recipes/recipe/new", label: "New recipe" });
});

test("the + button of an app does not need a tab", () => {
  const [recipe] = drawn.admin;
  const bar = phoneBar([{ ...drawn, admin: [{ ...recipe, phone: false }] } as unknown as PluginInfo]);
  expect(bar.tabs.map((t) => t.path)).toEqual(["/", "/posts", "/edit"]);
  expect(bar.add.label).toBe("New recipe");
});

test("no address is in the menu twice", () => {
  const all = paths("owner", [app, { ...drawn, id: "other" }]);
  expect(new Set(all).size).toBe(all.length);
});
