import { describe, expect, it } from "vitest";
import {
  COPY_END,
  COPY_MARK,
  collectText,
  indexText,
  MARK_END,
  MARK_START,
  markInText,
  markToHtml,
  queryTokens,
  queryWords,
  visibleText,
} from "./search.text.js";

describe("indexText", () => {
  it("adds a joined copy of each ZWNJ word, which a reader never sees", () => {
    const title = "خانه‌های نو در شهر";
    const indexed = indexText(title, "fa");
    expect(indexed).toContain(`${COPY_MARK} خانههای ${COPY_END}`);
    expect(visibleText(indexed)).toBe(title);
  });

  it("leaves a text without ZWNJ as it is, normalized", () => {
    expect(indexText("  Hello world ", "en")).toBe("Hello world");
  });
});

describe("collectText", () => {
  it("keeps the words of a block and leaves out ids, links and option values", () => {
    const block = {
      id: "01JC00000000000000000000B1",
      type: "text-image",
      data: {
        heading: "Who we are",
        body: "We report.",
        imageSide: "end",
        icon: "leaf",
        cta: { href: "/a" },
      },
      style: { layout: "split", background: "soft" },
    };
    expect(collectText([block])).toEqual(["Who we are", "We report."]);
  });
});

describe("visibleText", () => {
  const [o, c] = [COPY_MARK, COPY_END];
  it("cuts the copies off a whole text and off a window that ends in them", () => {
    expect(visibleText(`real text ${o} copy ${c} ${o} more ${c}`)).toBe("real text");
    expect(visibleText(`…end of text ${o} copy ${c} ${o} more`)).toBe("…end of text");
    expect(visibleText("no copies here")).toBe("no copies here");
  });

  it("a window that begins inside the copies shows nothing", () => {
    expect(visibleText(`…copyA ${c} ${o} copyB ${c} ${o} copyC`)).toBe("");
    expect(visibleText(`…copyA ${c} ${o} copyB ${c}`)).toBe("");
    expect(visibleText(`${o} copyA ${c} ${o} copyB`)).toBe("");
  });
});

describe("markInText", () => {
  const M = (s: string) => `${MARK_START}${s}${MARK_END}`;

  it("finds a word with or without its ZWNJ, from the start of a word only", () => {
    expect(markInText("ما گزارش می‌کنیم.", ["میکنیم"])).toBe(`ما گزارش ${M("می‌کنیم")}.`);
    expect(markInText("a nightcap at night", ["night"])).toBe(`a ${M("nightcap")} at ${M("night")}`);
    expect(markInText("midnight only", ["night"])).toBeUndefined();
    expect(markInText("some text", [])).toBeUndefined();
  });

  it("shows a window of whole words around the first one; a search word is never a pattern", () => {
    const long = `${"start ".repeat(40)}needle ${"end ".repeat(60)}`.trim();
    const shown = markInText(long, ["needle"]) ?? "";
    expect(shown.startsWith("…start ")).toBe(true);
    expect(shown.endsWith(" end…")).toBe(true);
    expect(shown).toContain(M("needle"));
    expect(shown.length).toBeLessThan(260);
    expect(markInText(`${"x".repeat(500)} needle`, ["needle"])).toBe(`…${M("needle")}`);
    // No space anywhere near: the window is cut in the long word, never the whole text.
    const noSpace = markInText(`${"a".repeat(5000)}/ needle${"/b".repeat(5000)}`, ["needle"]) ?? "";
    expect(noSpace).toContain(M("needle"));
    expect(noSpace.length).toBeLessThan(300);
    expect((markInText(`${"/a".repeat(5000)}/needle`, ["needle"]) ?? "").length).toBeLessThan(300);
    expect(markInText("abc", ["a.c"])).toBeUndefined();
  });

  it("a long text with no match stays fast", () => {
    const start = performance.now();
    expect(markInText("میکنی ".repeat(50_000), ["میکنیم"])).toBeUndefined();
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe("whole words", () => {
  const M = (s: string) => `${MARK_START}${s}${MARK_END}`;

  it("queryWords keeps a ZWNJ inside its word; queryTokens splits there", () => {
    expect(queryWords("می‌کنیم، مینویسند", "fa")).toEqual(["می‌کنیم", "مینویسند"]);
    expect(queryTokens("می‌کنیم", "fa")).toEqual(["می", "کنیم"]);
    expect(queryWords("\u200c \u200cآب\u200c", "fa")).toEqual(["آب"]);
  });

  it("only the last search word may be the start of a longer word", () => {
    expect(markInText("night nightcap", ["night", "cap"])).toBe(`${M("night")} nightcap`);
    expect(markInText("می‌کنید و می‌کنیم", ["می‌کنیم", "و"])).toBe(`می‌کنید ${M("و")} ${M("می‌کنیم")}`);
  });

  it("two marks that touch at a ZWNJ are one mark", () => {
    expect(markToHtml(`${M("می")}\u200c${M("کنیم")} و ${M("می")}\u200cنویسند`)).toBe(
      "<mark>می\u200cکنیم</mark> و <mark>می</mark>\u200cنویسند",
    );
  });
});
