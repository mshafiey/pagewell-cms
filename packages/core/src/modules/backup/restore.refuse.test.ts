import { EXPORT_ROWS_MAX, type SiteExport } from "@pagewell/schemas";
import { beforeAll, describe, expect, it } from "vitest";
import * as schema from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { importSite } from "./restore.service.js";
import { emptySite, exportOf, fullSite, LIVE_POST, plugins, testId } from "./restore.test-utils.js";

// A file is untrusted: one bad row stops the whole import, with a message that names it.

// biome-ignore lint/suspicious/noExplicitAny: the tests write wrong values into the rows on purpose
type Rows = Record<string, any[]>;
let file: SiteExport;
let t: TestDeps;
beforeAll(async () => {
  file = await exportOf(await fullSite());
  t = await emptySite();
});

/** The answer to the file after `change`; checks that a refused one wrote nothing. */
async function answer(change: (tables: Rows, file: Record<string, unknown>) => void) {
  const copy = structuredClone(file);
  change(copy.tables as Rows, copy as unknown as Record<string, unknown>);
  const site = t;
  const result = await importSite(site.deps, copy, plugins);
  if (result.ok) t = await emptySite();
  else expect(await site.deps.db.select().from(schema.settings)).toEqual([]);
  return result;
}
async function problems(change: Parameters<typeof answer>[0]): Promise<string> {
  const result = await answer(change);
  return result.ok ? "" : result.problems.join("\n");
}

describe("importSite refuses", () => {
  it("a file of another kind or version, and parts it does not know", async () => {
    expect(await problems((_, f) => Object.assign(f, { format: "other" }))).toMatch(/not a Pagewell export/);
    expect(await problems((_, f) => Object.assign(f, { version: 2 }))).toMatch(/update Pagewell first/);
    expect(await problems((rows) => Object.assign(rows, { sessions: [] }))).toMatch(/not know: "sessions"/);
    expect(await problems((rows) => Object.assign(rows.posts?.[0], { secret: 1 }))).toMatch(/"secret"/);
  });

  it("markup and unsafe links in the places of texts", async () => {
    const html = (rows: Rows) => Object.assign(rows.post_translations?.[0], { body: "<script></script>" });
    expect(await problems(html)).toMatch(/^Post "Lantern" \(en\): body: /m);
    const link = { type: "link", attrs: { href: "javascript:alert(1)" } };
    const node = { type: "text", text: "x", marks: [link] };
    const body = { type: "doc", content: [{ type: "paragraph", content: [node] }] };
    expect(await problems((rows) => Object.assign(rows.post_translations?.[0], { body }))).toMatch(/href/);
  });

  it("a theme that runs a script", async () => {
    const bad = (rows: Rows) =>
      Object.assign(rows.themes?.[0].files, { "page.html": "<script>alert(1)</script>" });
    expect(await problems(bad)).toMatch(/^Theme file page\.html: /m);
  });

  it("a media address that is not one core makes", async () => {
    for (const key of [
      "media/../../secret.webp",
      "backups/weekly-0.json",
      "media/2026/01/01jd0000000000000000000003-480.webp",
      "media/2026/01/01jd0000000000000000000003.pdf",
    ])
      expect(await problems((rows) => Object.assign(rows.media?.[0], { key })), key).toMatch(
        /Invalid key|not the address/,
      );
  });

  it("smaller copies of a PDF", async () => {
    const key = "media/2026/01/01jd0000000000000000000003.pdf";
    const pdf = (rows: Rows) => Object.assign(rows.media?.[0], { key, mimeType: "application/pdf" });
    expect(await problems(pdf)).toMatch(/"shelf\.webp": a PDF has no smaller copies/);
  });

  it("more rows than a site can have", async () => {
    const many = Array.from({ length: EXPORT_ROWS_MAX + 1 }, () => ({}));
    expect(await problems((rows) => Object.assign(rows, { tags: many }))).toBe(
      "tables.tags: More than 100000 rows: too many for one site",
    );
  });

  it("without a control character of the file in a message", async () => {
    const text = await problems((rows) => {
      Object.assign(rows.posts?.[0], { "\u001b[2Jcolumn\u202e": 1 });
      Object.assign(rows.page_translations?.[0].blocks[0], { "\u001b]0;title\u0007": 1 });
    });
    expect(text).toMatch(/"\[2Jcolumn"/);
    expect(text.replaceAll("\n", "")).not.toMatch(/[\p{Cc}\p{Cf}]/u);
  });

  it("broken references, circles and addresses used twice", async () => {
    const other = testId(99);
    expect(await problems((rows) => Object.assign(rows.posts?.[0], { categoryId: other }))).toMatch(
      `its category (${other}) is not in the file`,
    );
    const self = (rows: Rows) => Object.assign(rows.categories?.[0], { parentId: rows.categories?.[0].id });
    expect(await problems(self)).toMatch(/go in a circle/);
    const same = (rows: Rows) => Object.assign(rows.post_translations?.[0], { slug: "about" });
    expect(await problems(same)).toMatch(/another page or post has the address \/en\/about\//);
    expect(await problems((rows) => rows.posts?.push(rows.posts[0]))).toMatch(/two rows have the same id/);
    const loop = (rows: Rows) => Object.assign(rows.redirects?.[0], { toPath: "/old" });
    expect(await problems(loop)).toMatch(/leads back to itself/);
  });

  it("content without a text, a date or a known section", async () => {
    const noWords = (rows: Rows) => {
      rows.post_translations = rows.post_translations?.filter((row) => row.postId !== LIVE_POST) ?? [];
    };
    expect(await problems(noWords)).toMatch(/no text in any language/);
    const noDate = (rows: Rows) => Object.assign(rows.posts?.[0], { publishedAt: null });
    expect(await problems(noDate)).toMatch(/without a publish date/);
    const section = (rows: Rows) => Object.assign(rows.page_translations?.[0].blocks[0], { type: "tip" });
    expect(await problems(section)).toMatch(/section tip .*Unknown block type/);
  });

  it("app data that the app's own schema refuses", async () => {
    expect(await problems((rows) => Object.assign(rows.items?.[0], { draft: {} }))).toMatch(
      /title: Required/,
    );
    const fields = (rows: Rows) => Object.assign(rows.post_plugin_fields?.[0], { data: {} });
    expect(await problems(fields)).toMatch(/app shelf: title: Required/);
  });

  it("settings it does not know, and a site that shows sample content", async () => {
    const add = (key: string) => (rows: Rows) => rows.settings?.push({ ...rows.settings[0], key, value: {} });
    expect(await problems(add("ads"))).toMatch(/Setting "ads": this version does not know it/);
    expect(await problems(add("sandbox"))).toMatch(/sample content/);
  });
});

describe("importSite takes, with a note", () => {
  const notes = async (change: Parameters<typeof answer>[0]) => {
    const result = await answer(change);
    return result.ok ? result.notes.join("\n") : `refused: ${result.problems.join("\n")}`;
  };

  it("a section field this version does not know, left out", async () => {
    const extra = (rows: Rows) =>
      Object.assign(rows.page_translations?.[0].blocks[0].data, { style: { tone: "dark" } });
    expect(await notes(extra)).toMatch(/left out data\.style of hero/);
  });

  it("a section of an app that is not installed, and a table the file does not have", async () => {
    const other = (rows: Rows) => {
      rows.settings?.push({ ...rows.settings[0], key: "featureFlags", value: {} });
      for (const row of rows.settings ?? []) if (row.key === "plugins") row.value.wall = "on";
      Object.assign(rows.page_translations?.[0].blocks[0], { type: "wall-photos" });
      delete rows.form_messages;
    };
    const text = await notes(other);
    expect(text).toMatch(/skipped a section of an app that is not installed \("wall-photos"\)/);
    expect(text).toMatch(/Not in the file, so nothing to import: form_messages/);
  });
});
