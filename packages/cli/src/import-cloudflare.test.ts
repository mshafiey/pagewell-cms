import { mkdir, readFile, realpath, symlink, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { IMPORT_TABLES, runWeeklyBackup, uploadMedia } from "@pagewell/core";
import { pages, pageTranslations, posts, postTranslations, userRoles, users } from "@pagewell/core/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { run } from "./cli.js";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { type OpenSite, openSite } from "./site.js";
import { projectWrangler, type Wrangler } from "./wrangler.js";

// The real Wrangler on its local D1, R2 and KV: nothing here reaches Cloudflare.
process.env.WRANGLER_SEND_METRICS = "false";
const WRANGLER = dirname(createRequire(import.meta.url).resolve("wrangler/package.json"));
const SLOW = 120_000;

const ID = "01JD0000000000000000000001";
const OLD = { owner: "01JD0000000000000000000002", writer: "01JD0000000000000000000003" };
const NEW = { owner: "01JD0000000000000000000004", writer: "01JD0000000000000000000005" };
const T0 = "2026-01-02T00:00:00.000Z";
const PDF = new TextEncoder().encode("%PDF-1.7\n");
const HOSTILE = `it's "quoted"; DROP TABLE posts; -- BEGIN TRANSACTION; COMMIT; نیم\u200cفاصله 👩🏽‍🚀`;

const removes: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const remove of removes) await remove();
});

async function pagewell(dir: string, ...argv: string[]) {
  const printed = lines();
  const code = await run(argv, dir, printed.out, {});
  return { code, text: printed.text() };
}

/** A Cloudflare project with the core tables in its local database. */
async function cloudProject() {
  const p = await tempProject('export default { platform: "cloudflare" };\n');
  removes.push(p.remove);
  const config = {
    ...{ name: "site", compatibility_date: "2026-11-01" },
    d1_databases: [
      { binding: "DB", database_name: "site", database_id: "local", migrations_dir: "migrations" },
    ],
    r2_buckets: [{ binding: "MEDIA", bucket_name: "site-media" }],
    kv_namespaces: [{ binding: "KV", id: "local" }],
  };
  await writeFile(join(p.dir, "wrangler.jsonc"), JSON.stringify(config));
  await mkdir(join(p.dir, "node_modules"));
  await symlink(await realpath(WRANGLER), join(p.dir, "node_modules/wrangler"), "dir");
  await pagewell(p.dir, "build");
  const wrangler = projectWrangler(p.dir, "local");
  await wrangler.run("d1", "migrations", "apply", "DB");
  return { dir: p.dir, wrangler };
}

const addAccounts = (wrangler: Wrangler) =>
  wrangler.query(
    `INSERT INTO users (id, username, display_name, created_at) VALUES
     ('${NEW.owner}', 'boss', 'Boss', '${T0}'), ('${NEW.writer}', 'writer', 'Writer', '${T0}');
     INSERT INTO user_roles (user_id, role_id) VALUES ('${NEW.owner}', 'owner')`,
  );

async function addContent({ deps }: OpenSite) {
  const { db } = deps;
  const base = { createdAt: T0, updatedAt: T0 };
  await db.insert(users).values([
    { id: OLD.owner, username: "old-owner", displayName: "Old", createdAt: T0 },
    { id: OLD.writer, username: "writer", displayName: "Writer", createdAt: T0 },
  ]);
  await db.insert(userRoles).values({ userId: OLD.owner, roleId: "owner" });
  await db
    .insert(posts)
    .values({ id: ID, status: "published", authorId: OLD.writer, publishedAt: T0, ...base });
  const paragraph = {
    type: "paragraph" as const,
    content: [{ type: "text" as const, text: `${HOSTILE}\n`.repeat(200) }],
  };
  // About 200 KB: more than one statement of D1 may hold.
  const body = { type: "doc" as const, content: Array.from({ length: 10 }, () => paragraph) };
  const words = { summary: HOSTILE, seoTitle: null, seoDescription: null };
  await db
    .insert(postTranslations)
    .values({ postId: ID, locale: "en", title: "It's", slug: "its", body, ...words });
  await db.insert(pages).values({ id: ID, status: "draft", authorId: OLD.owner, ...base });
  await db
    .insert(pageTranslations)
    .values({ pageId: ID, locale: "en", title: "درباره", slug: "about", blocks: [] });
}

/** A site on Node with that content and one file; its data folder holds the export file. */
async function oldSite() {
  const p = await tempProject();
  removes.push(p.remove);
  const site = await openSite(p.dir, { PAGEWELL_SECRET: TEST_SECRET }, () => {});
  await addContent(site);
  const input = { filename: "قیمت.pdf", mimeType: "application/pdf" as const, size: PDF.length, alt: [] };
  const actor = { type: "user" as const, userId: OLD.owner, role: "owner" as const };
  const { key } = await uploadMedia(site.deps, actor, input, PDF.slice().buffer);
  const { key: backup } = await runWeeklyBackup(site.deps);
  const tables: Record<string, unknown[]> = {};
  for (const table of IMPORT_TABLES) tables[table] = await site.deps.db.all(`SELECT * FROM "${table}"`);
  await site.close();
  return { data: join(p.dir, "data"), file: join(p.dir, "data", backup), key, tables };
}

/** What the old rows look like on the new site: the writer has an account there, the old owner has not. */
const withNewAuthors = (rows: unknown[]) =>
  JSON.parse(
    JSON.stringify(rows).replaceAll(OLD.writer, NEW.writer).replaceAll(OLD.owner, NEW.owner),
  ) as unknown[];

let old: Awaited<ReturnType<typeof oldSite>>;
let cloud: Awaited<ReturnType<typeof cloudProject>>;
beforeAll(async () => {
  old = await oldSite();
  cloud = await cloudProject();
}, SLOW);

// These tests share one database and run in this order: each one starts from what the one before left there.
describe("pagewell import on Cloudflare", () => {
  it(
    "only checks the file without --local or --remote",
    async () => {
      const { code, text } = await pagewell(cloud.dir, "import", old.file, "--media", old.data);
      expect(code).toBe(0);
      expect(text).toMatch(/The file is fine: 1 posts, 1 pages/);
      expect(text).toMatch(/has 1 of its media files/);
      expect(text).toMatch(/nothing was sent or changed/);
      expect(await cloud.wrangler.query("SELECT id FROM posts")).toEqual([]);
      await expect(pagewell(cloud.dir, "import", "--media", old.data)).rejects.toMatchObject({ code: 2 });
      await expect(pagewell(cloud.dir, "import", old.file, "--local", "--remote")).rejects.toThrow(
        /not both/,
      );
    },
    SLOW,
  );

  it(
    "needs the owner account first",
    async () => {
      await expect(pagewell(cloud.dir, "import", old.file, "--local")).rejects.toThrow(
        /no owner account yet/,
      );
    },
    SLOW,
  );

  it(
    "leaves nothing behind when the database stops halfway, and says to run it again",
    async () => {
      await addAccounts(cloud.wrangler);
      await cloud.wrangler.query(
        "CREATE TRIGGER stop BEFORE INSERT ON pages BEGIN SELECT RAISE(ABORT, 'stopped here'); END",
      );
      const stopped = pagewell(cloud.dir, "import", old.file, "--local");
      await expect(stopped).rejects.toThrow(
        /stopped here.*\nNothing was imported.*Run the same command again/,
      );
      expect(await cloud.wrangler.query("SELECT id FROM posts")).toEqual([]);
      await cloud.wrangler.query("DROP TRIGGER stop");
    },
    SLOW,
  );

  it(
    "fills the empty database with the same rows and the bucket with the files",
    async () => {
      const { code, text } = await pagewell(cloud.dir, "import", old.file, "--media", old.data, "--local");
      expect(code).toBe(0);
      expect(text).toMatch(/Uploaded 1 media files/);
      expect(text).not.toContain("DROP TABLE");
      const all = IMPORT_TABLES.map((table) => `SELECT * FROM "${table}"`).join("; ");
      const answer = await cloud.wrangler.run("d1", "execute", "DB", "--json", "--command", all);
      const written = (JSON.parse(answer) as { results: unknown[] }[]).map((one) => one.results);
      expect(written).toEqual(IMPORT_TABLES.map((table) => withNewAuthors(old.tables[table] as unknown[])));
      const file = join(cloud.dir, "copy.pdf");
      await cloud.wrangler.run("r2", "object", "get", `site-media/${old.key}`, "--file", file);
      expect(await readFile(file)).toEqual(Buffer.from(PDF));
    },
    SLOW,
  );

  it(
    "leaves the search index to the site's job and records the import",
    async () => {
      const [row] = await cloud.wrangler.query(
        `SELECT (SELECT count(*) FROM settings WHERE key LIKE 'searchIndex%') AS state,
       (SELECT count(*) FROM audit_log WHERE action = 'site.import') AS imports, version FROM site_version`,
      );
      expect(row).toEqual({ state: 0, imports: 1, version: 2 });
    },
    SLOW,
  );

  it(
    "never changes a site with content, and can upload the media files again",
    async () => {
      const again = pagewell(cloud.dir, "import", old.file, "--local");
      await expect(again).rejects.toThrow(/has content already/);
      const empty = join(cloud.dir, "empty");
      await mkdir(empty);
      const none = await pagewell(cloud.dir, "import", "--media", "empty", "--local");
      expect(none.text).toContain(`1 media files were not uploaded:\n  ${old.key}`);
      const media = await pagewell(cloud.dir, "import", "--media", old.data, "--local");
      expect(media).toMatchObject({ code: 0, text: expect.stringMatching(/Uploaded 1 media files\.$/) });
    },
    SLOW,
  );
});
