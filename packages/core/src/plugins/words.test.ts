import { type Locale, LocaleSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { PluginDefinition } from "./contract.js";
import { tiny } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { pluginWordsIn } from "./words.js";

const LOCALES = LocaleSchema.options;
const FIRST = LOCALES[0] as Locale;
/** A text per locale: `<word> <locale>`, so each answer shows which locale it came from. */
const each = (word: string) =>
  Object.fromEntries(LOCALES.map((l) => [l, `${word} ${l}`])) as Record<Locale, string>;
const withWords = (id: string, list: unknown): PluginDefinition => ({
  ...tiny(id),
  permissions: [{ permission: `${id.replaceAll("-", "_")}:read`, roles: ["editor"] }],
  setup: (ctx) => ctx.words.add(list as never),
});

describe("plugin words", () => {
  it("give the page's locale, only for plugins that are on, under the plugin prefix", () => {
    createPluginRegistry([withWords("note-box", { heading: each("Correction") })]);
    for (const locale of LOCALES)
      expect(pluginWordsIn({ "note-box": "on" }, locale)).toEqual({
        note_box: { heading: `Correction ${locale}` },
      });
    expect(pluginWordsIn({}, FIRST)).toEqual({});
  });

  it("refuse a missing locale, an empty text, a bad key and an empty list at start", () => {
    const missing = { heading: { [FIRST]: "x" } };
    expect(() => createPluginRegistry([withWords("wa", missing)])).toThrow(/words.heading/);
    expect(() =>
      createPluginRegistry([withWords("wb", { heading: { ...each("x"), [FIRST]: " " } })]),
    ).toThrow(/words.heading/);
    expect(() => createPluginRegistry([withWords("wc", { "bad-key": each("x") })])).toThrow(
      /words.bad-key: Invalid key/,
    );
    expect(() => createPluginRegistry([withWords("wf", { noteHtml: each("x") })])).toThrow(
      /words.noteHtml: Invalid key/,
    );
  });

  it("refuse names a theme trusts as a link or a load, so a word never becomes a javascript: link or a tracker", () => {
    for (const [i, key] of ["url", "href", "src", "srcset", "srcSet", "uRL"].entries())
      expect(() =>
        createPluginRegistry([withWords(`wg${i}`, { [key]: each("javascript:alert(1)") })]),
      ).toThrow(`words.${key}: Invalid key`);
    expect(() => createPluginRegistry([withWords("wd", {})])).toThrow(/1 to 50 words/);
  });

  it("can be added once per plugin", () => {
    const twice: PluginDefinition = {
      ...tiny("we"),
      setup: (ctx) => {
        ctx.words.add({ a: each("a") });
        ctx.words.add({ b: each("b") });
      },
    };
    expect(() => createPluginRegistry([twice])).toThrow();
  });
});
