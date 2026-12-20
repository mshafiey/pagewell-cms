import type { HeadTag, Settings } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../modules/settings/settings.defaults.js";
import type { PluginContext, PluginDefinition } from "./contract.js";
import { pluginHeadHosts, pluginHeadTags } from "./head.js";
import { tiny } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";

/** Settings with an optional token: `{}` parses, so the plugin has defaults. */
const tokenOf = {
  safeParse: (v: unknown) =>
    typeof v === "object" && v !== null
      ? { success: true as const, data: v as { token?: string } }
      : { success: false as const },
};
const withHead = (id: string, setup: (ctx: PluginContext) => void): PluginDefinition => ({
  ...tiny(id),
  settings: tokenOf,
  setup,
});
const counter = (src: string): HeadTag => ({ kind: "script", src, defer: true });

const registry = createPluginRegistry([
  withHead("counta", (ctx) =>
    ctx.head.add({
      scriptHosts: ["cdn.example.com"],
      connectHosts: ["count.example.com"],
      tags: (s) =>
        (s as { token?: string }).token
          ? [counter("https://cdn.example.com/c.js"), counter("https://elsewhere.example/c.js")]
          : [],
    }),
  ),
  withHead("countb", (ctx) =>
    ctx.head.add({
      scriptHosts: ["b.example.com"],
      tags: () => {
        throw new Error("broken");
      },
    }),
  ),
]);
const settings = (plugins: Record<string, "on">, token = true): Settings => ({
  ...DEFAULT_SETTINGS,
  plugins,
  pluginSettings: token ? { counta: { token: "t" } } : {},
});

describe("plugin head tags", () => {
  it("come from the plugins that are on, with their parsed settings", () => {
    expect(pluginHeadTags(settings({}))).toEqual([]);
    expect(pluginHeadTags(settings({ counta: "on" }, false))).toEqual([]);
    expect(pluginHeadTags(settings({ counta: "on" }))).toEqual([counter("https://cdn.example.com/c.js")]);
  });

  it("drop a tag from an undeclared host and a plugin that throws, and say so", () => {
    const refused: string[] = [];
    pluginHeadTags(settings({ counta: "on", countb: "on" }), (id) => refused.push(id));
    expect(refused).toEqual(["counta", "countb"]);
  });

  it("give the CSP the declared hosts of every installed plugin", () => {
    expect(pluginHeadHosts(registry)).toEqual({
      script: ["cdn.example.com", "b.example.com"],
      connect: ["cdn.example.com", "count.example.com", "b.example.com"],
    });
  });

  it("refuse at start bad hosts, no host and a second head part", () => {
    let n = 0;
    const make = (setup: (ctx: PluginContext) => void) => () =>
      createPluginRegistry([withHead(`headbad${++n}`, setup)]);
    const tags = () => [];
    expect(make((ctx) => ctx.head.add({ scriptHosts: [], tags }))).toThrow(/1 to 5 hosts/);
    expect(make((ctx) => ctx.head.add({ scriptHosts: ["*.example.com"], tags }))).toThrow(/invalid host/);
    expect(make((ctx) => ctx.head.add({ scriptHosts: ["https://cdn.example.com"], tags }))).toThrow(
      /invalid host/,
    );
    const twice = (ctx: PluginContext) => {
      ctx.head.add({ scriptHosts: ["a.example.com"], tags });
      ctx.head.add({ scriptHosts: ["a.example.com"], tags });
    };
    expect(make(twice)).toThrow(/registered twice: head/);
  });
});
