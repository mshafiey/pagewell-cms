import {
  type Actor,
  countPosts,
  createDeps,
  listPosts,
  registerSearchIndex,
  updatePost,
} from "@pagewell/core";
import { memoryPageCache } from "@pagewell/core/ports";
import { type KeepRead, listLiveCards, listLiveCardsPerCategory } from "@pagewell/core/public";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { D1Database } from "./bindings.js";
import { applyCoreMigrations, type LocalSite, localSite } from "./local.test-utils.js";
import { createCloudflarePlatform } from "./platform.js";
import { createWorker } from "./worker.js";

// Cloudflare limits the rows a database reads per day, so no page and no save may read more rows because the site has
// more posts (ADR 0111). The rows are the ones D1 itself counts, on the same site with few and with many posts.

type Result = { meta: { rows_read: number } };
type Statement = { bind(...v: unknown[]): Statement; all(): Promise<Result>; raw(): Promise<unknown[]> };
type RawD1 = { prepare(sql: string): Statement; batch(statements: unknown[]): Promise<Result[]> };

const FEW = 120;
const MANY = 600;
/** What one more level of an index or a fuller list may cost; far below one row per added post. */
const SLACK = 15;

/** A D1 binding that adds up the rows read, also of `raw()`, which reports none: that query runs once more. */
function countingD1(real: RawD1) {
  const count = { rows: 0 };
  const seen = <T extends Result>(result: T) => {
    count.rows += result.meta.rows_read;
    return result;
  };
  const inner = new WeakMap<object, Statement>();
  const wrap = (statement: Statement, sql: string): object => {
    const wrapped = {
      bind: (...values: unknown[]) => wrap(statement.bind(...values), sql),
      all: async () => seen(await statement.all()),
      run: async () => seen(await statement.all()),
      raw: async () => {
        if (!/^\s*select/i.test(sql)) throw new Error(`cannot count the rows of: ${sql}`);
        seen(await statement.all());
        return statement.raw();
      },
    };
    inner.set(wrapped, statement);
    return wrapped;
  };
  const db = {
    prepare: (sql: string) => wrap(real.prepare(sql), sql),
    batch: async (all: object[]) => (await real.batch(all.map((s) => inner.get(s)))).map(seen),
  };
  return { db: db as unknown as D1Database, count };
}

const AT = "strftime('%Y-%m-%dT%H:%M:%fZ', '2026-01-01', '+' || i || ' minutes')";
const POSTS = (from: number, to: number) =>
  `WITH RECURSIVE n(i) AS (SELECT ${from} UNION ALL SELECT i + 1 FROM n WHERE i < ${to})`;
const BODY = '{"type":"doc","content":[]}';

/** Published posts number `from` to `to` in two languages, in three categories, each with a tag and its search rows. */
const postsSql = (from: number, to: number) => [
  `INSERT INTO posts (id, type, status, author_id, category_id, published_at, created_at, updated_at)
    ${POSTS(from, to)} SELECT 'post-' || i, 'post', 'published', 'u1', 'cat-' || (i % 3), ${AT}, ${AT}, ${AT} FROM n`,
  ...["en", "fa"].flatMap((locale) => [
    `INSERT INTO post_translations (post_id, locale, title, slug, body)
      ${POSTS(from, to)} SELECT 'post-' || i, '${locale}', 'Title ' || i, 'post-' || i, '${BODY}' FROM n`,
    `INSERT INTO search_index (entity_type, entity_id, locale, title, body)
      ${POSTS(from, to)} SELECT 'post', 'post-' || i, '${locale}', 'Title ' || i, 'word' || i FROM n`,
  ]),
  `INSERT INTO post_tags (post_id, tag_id) ${POSTS(from, to)} SELECT 'post-' || i, 'tag-1' FROM n`,
  "INSERT INTO search_rows SELECT rowid, entity_type, entity_id FROM search_index WHERE rowid > (SELECT coalesce(max(id), 0) FROM search_rows)",
  "UPDATE site_version SET version = version + 1",
];

const SITE = [
  "INSERT INTO users (id, username, display_name, created_at) VALUES ('u1', 'editor', 'Editor', '2026-01-01')",
  `INSERT INTO settings ("key", value, updated_at) VALUES ('locales', '["en","fa"]', '2026-01-01'), ('defaultLocale', '"en"', '2026-01-01')`,
  ...[0, 1, 2].flatMap((n) => [
    `INSERT INTO categories (id) VALUES ('cat-${n}')`,
    `INSERT INTO category_translations (category_id, locale, name, slug) VALUES ('cat-${n}', 'en', 'Cat ${n}', 'cat-${n}')`,
  ]),
  "INSERT INTO tags (id) VALUES ('tag-1')",
  "INSERT INTO tag_translations (tag_id, locale, name, slug) VALUES ('tag-1', 'en', 'Tag', 'tag')",
  `INSERT INTO menus (id, "key", locale, items, updated_at) VALUES ('m1', 'main', 'en',
    '[{"id":"i1","label":"A post","target":{"type":"post","id":"post-7"},"children":[]}]', '2026-01-01')`,
];

let site: LocalSite;
/** Wrangler's local cache keeps nothing outside a Worker, so the pages are kept in memory. */
const cache = memoryPageCache();
let raw: RawD1;
let rowsOf: (work: () => Promise<unknown>) => Promise<number>;
let get: (path: string) => Promise<Response>;
const actor: Actor = { type: "user", userId: "u1", role: "owner" };

const run = (statements: string[]) => raw.batch(statements.map((s) => raw.prepare(s)));
const deps = () => {
  const made = createDeps(createCloudflarePlatform(site.env, site.ctx, { cache }), "test");
  registerSearchIndex(made);
  return made;
};

beforeAll(async () => {
  site = await localSite();
  await applyCoreMigrations(site.env);
  raw = site.env.DB as unknown as RawD1;
  const { db, count } = countingD1(raw);
  site.env = { ...site.env, DB: db };
  const worker = createWorker({ platform: { cache, log: () => {} } });
  get = (path) => worker.fetch(new Request(`http://localhost:8787${path}`), site.env, site.ctx);
  rowsOf = async (work) => {
    count.rows = 0;
    await work();
    return count.rows;
  };
  await run(SITE);
  await run(postsSql(1, FEW));
  // The worker checks the migrations once.
  await get("/robots.txt");
}, 60_000);
afterAll(() => site?.dispose());

const draw = (path: string) => async () => {
  const res = await get(path);
  if (res.status !== 200 || res.headers.get("x-cache")) throw new Error(`${path}: ${res.status}`);
  await res.text();
  await site.ctx.settle();
};
/** Keeps an answer for one site version, as the page store does. */
const store = new Map<string, unknown>();
const keep: KeepRead = async <T>(key: string, read: () => Promise<T>) => {
  if (!store.has(key)) store.set(key, await read());
  return store.get(key) as T;
};

/** The sitemap is not here: it names every post. */
const WORK: [name: string, work: () => Promise<unknown>][] = [
  ["the front page", draw("/en/")],
  ["a post", draw("/en/post-50/")],
  ["page 2 of a category", draw("/en/category/cat-1/2/")],
  ["a feed", draw("/rss-en.xml")],
  ["the list for AI readers", draw("/llms.txt")],
  ["a search", draw("/en/search/?q=word99")],
  ["posts per category", () => listLiveCardsPerCategory(deps(), "en", ["cat-0", "cat-1", "cat-2"], 4)],
  ["posts by id", () => listLiveCards(deps(), "en", { ids: ["post-3", "post-70"], limit: 2 })],
  ["a list in the admin", () => listPosts(deps(), actor, { limit: 20, trashed: "false", ai: "false" })],
  ["the numbers of that list", () => countPosts(deps(), actor, keep)],
  [
    "a save",
    () =>
      updatePost(deps(), actor, "post-60", {
        translations: [{ locale: "en", title: "New", slug: "post-60", body: { type: "doc", content: [] } }],
      }),
  ],
];

async function measure() {
  const out: Record<string, number> = {};
  // These read every post once after each change of the site, and keep the numbers for what comes next.
  store.clear();
  await draw("/en/category/cat-1/")();
  await countPosts(deps(), actor, keep);
  for (const [name, work] of WORK) out[name] = await rowsOf(work);
  return out;
}

describe("rows read as a site grows", () => {
  it("stay the same for a page, a list and a save with five times the posts", async () => {
    const few = await measure();
    await run(postsSql(FEW + 1, MANY));
    const many = await measure();
    const grown = Object.keys(few).filter((name) => (many[name] ?? 0) > (few[name] ?? 0) + SLACK);
    expect(grown.map((name) => `${name}: ${few[name]} -> ${many[name]} rows`)).toEqual([]);
  }, 60_000);
});
