import { expect, it } from "vitest";
import { installedApps } from "./apps.js";
import { tiny } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

it("lists every installed app with its words, also the ones that are off", () => {
  const one = tiny("one");
  createPluginRegistry([one, tiny("two")]);
  const { name, what, adds } = one.about;
  const apps = installedApps({ two: "on" });
  expect(apps[0]).toEqual({ name, what, adds, on: false });
  expect(apps.map((app) => app.on)).toEqual([false, true]);
});
