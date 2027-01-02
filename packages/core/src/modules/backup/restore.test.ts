// What a weekly backup must hold: every table is decided on, and the file fills an empty site again.
import type { SiteExport } from "@pagewell/schemas";
import { eq, getTableName, isTable, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as schema from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { auditRows, OTHER, USER } from "../content.test-utils.js";
import { readSiteVersion } from "../live/site-version.js";
import { REBUILD_PER_RUN } from "../search/search.rebuild.js";
import { searchContent } from "../search/search.service.js";
import { getSettings } from "../settings/settings.service.js";
import type { SiteEnv } from "../site-draft/site-draft.test-utils.js";
import { EXPORT_PART_NAMES, readExportPart } from "./backup.repo.js";
import { importSite } from "./restore.service.js";
import { emptySite, exportOf, fullSite, ITEM, LIVE_POST, plugins, testId } from "./restore.test-utils.js";

/** Left out on purpose. A new table fails the test below until it is exported or named here with its reason. */
const NOT_EXPORTED = [
  // Secrets and sign-in state.
  ...["sessions", "user_passwords", "totp_secrets", "passkeys", "login_links", "auth_challenges"],
  ...["recovery_codes", "external_identities", "login_failures", "preview_links"],
  ...["oauth_clients", "oauth_grants", "audit_log"],
  // The webhook's encrypted secret and the changes waiting to be sent (ADR 0063).
  ...["webhook", "webhook_outbox"],
  // Filled by migrations.
  ...["roles", "content_types"],
  // Where the search rows are: built again with them.
  "search_rows",
  // Only a counter for the page cache.
  "site_version",
  // History of older versions and finished or waiting AI work; the live content itself is exported.
  ...["revisions", "proposals", "ai_notes"],
  // Guests' answers to shared drafts: review history in a guest's own words.
  "guest_answers",
  // The open site preview: without its steps it could not be applied.
  ...["site_draft", "site_draft_steps", "site_draft_step_parts", "site_applied", "site_applied_parts"],
];

const tables = Object.values(schema).filter((value) => isTable(value));
let site: SiteEnv;
let file: SiteExport;
let t: TestDeps;

/** The tables of an export without what is never imported (accounts) or built again (the search state). */
function content({ tables: all }: SiteExport) {
  const { users: _users, user_roles: _roles, ...rest } = all;
  const settings = (rest.settings as { key: string }[]).filter((row) => !row.key.startsWith("searchIndex"));
  return { ...rest, settings };
}

beforeAll(async () => {
  site = await fullSite();
  file = await exportOf(site);
});
beforeEach(async () => {
  t = await emptySite();
});

describe("weekly backup", () => {
  it("decides on every table of the database", async () => {
    const exported: string[] = [];
    for (const part of EXPORT_PART_NAMES) {
      exported.push(...Object.keys(await readExportPart(site.deps.db, part)));
    }
    expect([...exported, ...NOT_EXPORTED].sort()).toEqual(tables.map((x) => getTableName(x)).sort());
  });
});

describe("importSite", () => {
  it("gives back the same content: export, import, export", async () => {
    for (const [name, rows] of Object.entries(content(file))) expect(rows, name).not.toHaveLength(0);
    const result = await importSite(t.deps, file, plugins);
    expect(result).toMatchObject({ ok: true, notes: [], counts: { posts: 2, pages: 2, items: 1 } });
    const again = await exportOf(t);
    expect(content(again)).toEqual(content(file));
    expect(again.mediaFiles).toEqual(file.mediaFiles);
  });

  it("makes the site ready: search, settings, page cache and the audit log", async () => {
    const version = await readSiteVersion(t.deps);
    await getSettings(t.deps);
    await importSite(t.deps, file, plugins);
    const found = async (q: string) =>
      (await searchContent(t.deps, { q, itemTypes: ["shelf:book"], limit: 9 })).items.map((i) => i.id);
    expect(await found("lantern")).toEqual([LIVE_POST]);
    expect(await found("atlas")).toEqual([ITEM]);
    expect(await found("later")).toEqual([]);
    expect(await found("hello")).toHaveLength(2);
    expect((await getSettings(t.deps)).settings).toMatchObject({ locales: ["en", "fa"] });
    expect(await readSiteVersion(t.deps)).toBe(version + 1);
    expect(await auditRows(t, "site.import")).toMatchObject([{ actorType: "system" }]);
  });

  it("never brings accounts: an author keeps the work with an account of the same name, else the owner", async () => {
    await t.deps.db.delete(schema.users).where(eq(schema.users.id, OTHER));
    const strange = { ...file, tables: { ...file.tables, users: [{ id: OTHER, username: "stranger" }] } };
    expect(await importSite(t.deps, strange, plugins)).toMatchObject({
      ok: true,
      notes: [expect.stringMatching(/1 author\(s\) without an account here/)],
    });
    expect(await t.deps.db.select({ id: schema.users.id }).from(schema.users)).toEqual([{ id: USER }]);
    const authors = await t.deps.db.select({ by: schema.posts.authorId }).from(schema.posts);
    expect(authors).toEqual([{ by: USER }, { by: USER }]);
  });

  it("finds the author's account by username when its id is another one", async () => {
    const id = "01J00000000000000000000009";
    await t.deps.db.update(schema.users).set({ id }).where(eq(schema.users.id, OTHER));
    await importSite(t.deps, file, plugins);
    const [post] = await t.deps.db.select().from(schema.posts).where(eq(schema.posts.id, LIVE_POST));
    expect(post?.authorId).toBe(id);
  });

  it("finds the author's account by email when the username is another one", async () => {
    const [id, email] = ["01J00000000000000000000009", "two@example.test"];
    await t.deps.db.update(schema.users).set({ id, email }).where(eq(schema.users.id, OTHER));
    const users = [{ id: OTHER, username: "second", email }];
    await importSite(t.deps, { ...file, tables: { ...file.tables, users } }, plugins);
    const [post] = await t.deps.db.select().from(schema.posts).where(eq(schema.posts.id, LIVE_POST));
    expect(post?.authorId).toBe(id);
  });

  it("counts the people who wrote only app items", async () => {
    const items = file.tables.items?.map((row) => ({ ...(row as object), createdBy: "someone else" }));
    const result = await importSite(t.deps, { ...file, tables: { ...file.tables, items } }, plugins);
    expect(result).toMatchObject({ notes: [expect.stringMatching(/what 1 author\(s\)/)] });
  });

  it("puts every post in the search index, also more than one step of the rebuild takes", async () => {
    const { posts = [], post_translations = [] } = file.tables;
    const live = posts.find((row) => (row as { id: string }).id === LIVE_POST) as object;
    const words = post_translations[0] as object;
    const more = Array.from({ length: REBUILD_PER_RUN + 5 }, (_, i) => testId(200 + i));
    const tables = {
      ...file.tables,
      posts: [...posts, ...more.map((id) => ({ ...live, id }))],
      post_translations: [
        ...post_translations,
        ...more.map((postId, i) => ({ ...words, postId, title: `Harbour ${i}`, slug: `harbour-${i}` })),
      ],
    };
    expect(await importSite(t.deps, { ...file, tables }, plugins)).toMatchObject({ ok: true });
    const last = await searchContent(t.deps, { q: `Harbour ${more.length - 1}`, limit: 9 });
    expect(last.items.map((item) => item.id)).toContain(more.at(-1));
    const [row] = await t.deps.db.all<{ n: number }>(
      sql`SELECT count(DISTINCT entity_id) AS n FROM search_index`,
    );
    expect(row?.n).toBeGreaterThanOrEqual(more.length);
  });

  it("skips what belongs to an app that is not installed, and says so", async () => {
    const result = await importSite(t.deps, file, []);
    expect(result).toMatchObject({
      ok: true,
      counts: { items: 0, post_plugin_fields: 0 },
      notes: [
        expect.stringMatching(/"shelf" is not installed here: skipped its settings, 1 items.* 1 posts/),
      ],
    });
    const { settings } = await getSettings(t.deps);
    expect([settings.plugins, settings.pluginSettings]).toEqual([{}, {}]);
  });

  it("refuses a site with content or without an owner", async () => {
    await importSite(t.deps, file, plugins);
    await expect(importSite(t.deps, file, plugins)).rejects.toMatchObject({ code: "conflict" });
    const noOwner = await emptySite();
    await noOwner.deps.db.delete(schema.userRoles);
    await expect(importSite(noOwner.deps, file, plugins)).rejects.toThrow(/no owner yet/);
  });

  it("writes nothing when the database stops it half way", async () => {
    await t.deps.db.run(
      sql.raw("CREATE TRIGGER stop BEFORE INSERT ON items BEGIN SELECT RAISE(ABORT, 'stop'); END"),
    );
    await expect(importSite(t.deps, file, plugins)).rejects.toThrow();
    expect(await t.deps.db.select().from(schema.posts)).toEqual([]);
    expect(await t.deps.db.select().from(schema.pages)).toEqual([]);
  });
});
