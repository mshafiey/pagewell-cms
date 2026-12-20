import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ASSETS_DIR } from "./index.js";

const UI_JS = readFileSync(join(ASSETS_DIR, "ui.js"), "utf8");

type Click = () => void | Promise<void>;

/** An embed block: `el` with its slot and button; returns the frame that replaced the slot, if any. */
function fakeEmbed(src: string) {
  let click: Click | undefined;
  const button = { addEventListener: (_: string, fn: Click) => (click = fn) };
  const replaced: { frame?: Record<string, unknown> & { attrs: Record<string, string> } } = {};
  const slot = {
    querySelector: () => button,
    replaceWith: (f: typeof replaced.frame) => (replaced.frame = f),
  };
  const el = {
    dataset: { pwEmbed: src, title: "Video" },
    querySelector: (s: string) => (s === ".pw-embed-slot" ? slot : null),
  };
  return { el, click: () => click?.(), replaced };
}

function run(bySelector: Record<string, object[]>, navigator: object = {}) {
  const document = {
    querySelectorAll: (sel: string) => bySelector[sel] ?? [],
    createElement: () => {
      const attrs: Record<string, string> = {};
      return { attrs, setAttribute: (k: string, v: string) => (attrs[k] = v), focus() {} };
    },
  };
  new Function("document", "navigator", "setTimeout", UI_JS)(document, navigator, () => {});
}

describe("ui.js", () => {
  it("loads a player in a sandboxed frame only after the click", () => {
    const embed = fakeEmbed("https://player.example.test/v/1");
    run({ "[data-pw-embed]": [embed.el] });
    expect(embed.replaced.frame).toBeUndefined();
    embed.click();
    expect(embed.replaced.frame).toMatchObject({ src: "https://player.example.test/v/1", title: "Video" });
    expect(embed.replaced.frame?.attrs.sandbox).not.toContain("allow-top-navigation");
  });

  it("never loads a player address that is not https", () => {
    const embed = fakeEmbed("javascript:alert(1)");
    run({ "[data-pw-embed]": [embed.el] });
    embed.click();
    expect(embed.replaced.frame).toBeUndefined();
  });

  it("shows a copy button that copies the code next to it", async () => {
    let click: Click | undefined;
    const writeText = vi.fn(async () => {});
    const btn = {
      hidden: true,
      textContent: "Copy",
      dataset: { pwCopy: "", done: "Copied" } as Record<string, string>,
      parentElement: { querySelector: () => ({ textContent: "npm i" }) },
      addEventListener: (_: string, fn: Click) => (click = fn),
    };
    run({ "button[data-pw-copy]": [btn] }, { clipboard: { writeText } });
    expect(btn.hidden).toBe(false);
    await click?.();
    expect(writeText).toHaveBeenCalledWith("npm i");
    expect(btn.textContent).toBe("Copied");
  });
});
