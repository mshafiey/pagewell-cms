import { getPost, listPosts } from "@pagewell/core";
import { createPluginRegistry, listPlugins } from "@pagewell/core/plugins";
import { plainText } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";
import {
  claimInboxEntry,
  definePlugin,
  draftFromInboxEntry,
  type FormStore,
  getInboxEntry,
  listInboxEntries,
  type PluginPublicForm,
  purgeFormEntries,
  setInboxStatus,
} from "./index.js";
import { screenFields } from "./screen-fields.js";
import { aiAs, type PluginTest, personAs, testPlugin } from "./testing.js";

// A form inbox (ADR 0050): visitors' entries with a status, read and changed through core routes.

const Idea = z.strictObject({ headline: plainText(120), where: plainText(80).optional() });
type Idea = z.infer<typeof Idea>;
const TABLE = `CREATE TABLE desk_ideas (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL,
  created_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', post_id TEXT);
--> statement-breakpoint
CREATE INDEX desk_ideas_sender ON desk_ideas (ip_hash, created_at);`;

const inbox = {
  label: "Story ideas",
  permission: "desk:read_ideas",
  statuses: ["new", "used", "dismissed"],
  fields: screenFields(Idea),
  post: {
    status: "used",
    draft: (d: Idea) => ({ translations: [{ locale: "en" as const, title: d.headline }] }),
  },
};

const desk = (extra: Partial<PluginPublicForm<Idea>> = {}, migration = TABLE, id = "desk") =>
  definePlugin({
    id,
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Desk", what: "Story ideas.", adds: "an ideas inbox.", icon: "inbox" },
    permissions:
      id === "desk" ? [{ permission: "desk:read_ideas", roles: ["owner", "admin", "editor"] }] : [],
    migrations: [{ id: "0001_ideas", sql: migration.replaceAll("desk_", `${id}_`) }],
    setup(ctx) {
      ctx.forms.public({
        name: "idea",
        fields: Idea,
        table: `${id}_ideas`,
        inbox: { ...inbox, permission: id === "desk" ? "desk:read_ideas" : "posts:read" },
        ...extra,
      });
    },
  });

const editor = personAs("editor");
const entries = async (t: PluginTest) =>
  (
    (await t.admin("GET", "/inbox/idea/entries", { actor: editor })) as {
      items: { id: string; status: string }[];
    }
  ).items;

const DESK = desk();
const FORM = {
  name: "idea",
  table: "desk_ideas",
  fields: Idea,
  isOpen: () => true,
  inbox: { statuses: inbox.statuses, post: true, statusAt: false },
};

describe("form inboxes", () => {
  let t: PluginTest;
  beforeEach(async () => {
    t = await testPlugin(DESK);
    await t.turnOn();
    await t.send("idea", { fields: { headline: "Market moves" }, captchaToken: "x" });
  });

  it("lists a new entry with the first status, without the sender's hash", async () => {
    const [entry] = await entries(t);
    expect(entry).toMatchObject({ status: "new", data: { headline: "Market moves" }, postId: null });
    expect(entry).not.toHaveProperty("ipHash");
    expect(JSON.stringify(entry)).not.toContain("ip_hash");
  });

  it("changes an entry's status to one of its own and audits it; another status is refused", async () => {
    const [entry] = await entries(t);
    const path = `/inbox/idea/entries/${entry?.id}`;
    expect(await t.admin("PUT", path, { actor: editor, body: { status: "dismissed" } })).toMatchObject({
      status: "dismissed",
    });
    await expect(t.admin("PUT", path, { actor: editor, body: { status: "gone" } })).rejects.toMatchObject({
      code: "validation",
    });
    const form = {
      name: "idea",
      table: "desk_ideas",
      fields: Idea,
      isOpen: () => true,
      inbox: { statuses: inbox.statuses, post: true, statusAt: false },
    };
    expect(await listInboxEntries(t.deps, form, { status: "new" })).toEqual([]);
    expect(await setInboxStatus(t.deps, null, form, entry?.id ?? "", "new")).toMatchObject({ status: "new" });
  });

  it("makes one post draft from an entry and marks it used", async () => {
    const [entry] = await entries(t);
    const path = `/inbox/idea/entries/${entry?.id}/post`;
    const done = (await t.admin("POST", path, { actor: editor })) as { status: string; postId: string };
    expect(done.status).toBe("used");
    expect(await getPost(t.deps, editor, done.postId)).toMatchObject({ status: "draft" });
    await expect(t.admin("POST", path, { actor: editor })).rejects.toMatchObject({ code: "conflict" });
  });

  it("is for people with its permission only: never the AI, never an author", async () => {
    await expect(t.admin("GET", "/inbox/idea/entries", { actor: aiAs("owner") })).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(t.admin("GET", "/inbox/idea/entries", { actor: personAs("author") })).rejects.toMatchObject({
      code: "forbidden",
    });
    const shown = listPlugins(t.registry, { desk: "on" }, (p) => p !== "desk:read_ideas");
    expect(shown[0]?.inboxes).toEqual([]);
    expect(listPlugins(t.registry, { desk: "on" })[0]?.inboxes[0]).toMatchObject({
      name: "idea",
      post: true,
    });
  });

  it("hides a page that takes the inbox's place from people without the inbox's permission", async () => {
    const page = { icon: "mail", group: "content", script: "main.js" } as const;
    const base = desk({}, TABLE, "deskpage");
    const own = definePlugin({
      ...base,
      setup(ctx) {
        base.setup(ctx);
        ctx.admin.page({ ...page, name: "idea", label: "Ideas" });
        ctx.admin.page({ ...page, name: "board", label: "Board" });
      },
    });
    const registry = createPluginRegistry([own]);
    const pages = (may?: (p: string) => boolean) =>
      listPlugins(registry, { deskpage: "on" }, may)[0]?.admin.map((p) => p.name);
    expect(pages()).toEqual(["idea", "board"]);
    expect(pages((p) => p !== "posts:read")).toEqual(["board"]);
  });

  it("refuses at start a table without a status or post_id column and a post status it does not have", () => {
    const noStatus = TABLE.replace("status TEXT NOT NULL DEFAULT 'new', ", "");
    expect(() => createPluginRegistry([desk({}, noStatus, "deska")])).toThrow(/status TEXT/);
    expect(() => createPluginRegistry([desk({}, TABLE.replace(", post_id TEXT", ""), "deskb")])).toThrow(
      /post_id/,
    );
    const post = { ...inbox.post, status: "archived" };
    expect(() =>
      createPluginRegistry([desk({ inbox: { ...inbox, post, permission: "posts:read" } }, TABLE, "deskc")]),
    ).toThrow(/post.status/);
    expect(() =>
      createPluginRegistry([
        desk({ inbox: { ...inbox, statuses: ["new"], permission: "posts:read" } }, TABLE, "deskd"),
      ]),
    ).toThrow(/inbox/);
  });

  it("claims an entry once: of two calls at once, one wins and the other writes nothing", async () => {
    const [entry] = await entries(t);
    const id = entry?.id ?? "";
    const claim = () => claimInboxEntry(t.deps, aiAs("owner"), FORM, id, { from: "new", to: "used" });
    const [a, b] = await Promise.all([claim(), claim()]);
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(await getInboxEntry(t.deps, FORM, id)).toMatchObject({ status: "used" });
    await expect(claim()).resolves.toBeNull();
    await expect(claimInboxEntry(t.deps, null, FORM, id, { from: "used", to: "gone" })).rejects.toMatchObject(
      { code: "validation" },
    );
  });

  it("makes one AI post draft per entry and links it, even when asked twice at once", async () => {
    const [entry] = await entries(t);
    const id = entry?.id ?? "";
    const step = {
      from: "new",
      to: "used",
      draft: (d: Idea) => ({ translations: [{ locale: "en" as const, title: d.headline }] }),
    };
    const ai = aiAs("owner");
    const [a, b] = await Promise.all([
      draftFromInboxEntry(t.deps, ai, FORM, id, step),
      draftFromInboxEntry(t.deps, ai, FORM, id, step),
    ]);
    const won = a ?? b;
    expect([a, b].filter(Boolean)).toHaveLength(1);
    expect(await getInboxEntry(t.deps, FORM, id)).toMatchObject({ status: "used", postId: won?.postId });
    expect(await getPost(t.deps, editor, won?.postId ?? "")).toMatchObject({ status: "draft" });
    expect(
      (await listPosts(t.deps, editor, { limit: 20, trashed: "false", ai: "false" })).items,
    ).toHaveLength(1);
  });

  it("gives the entry back when the draft is refused", async () => {
    const [entry] = await entries(t);
    const id = entry?.id ?? "";
    const bad = { from: "new", to: "used", draft: () => ({ translations: [] }) };
    await expect(draftFromInboxEntry(t.deps, editor, FORM, id, bad)).rejects.toMatchObject({
      code: "validation",
    });
    expect(await getInboxEntry(t.deps, FORM, id)).toMatchObject({ status: "new", postId: null });
  });
});

describe("the pages of an inbox", () => {
  type Page = { items: { id: string; data: Idea }[]; nextCursor: string | null };
  let t: PluginTest;
  const page = (query: Record<string, string>) =>
    t.admin("GET", "/inbox/idea/entries", { actor: editor, query }) as Promise<Page>;
  const titles = (p: Page) => p.items.map((e) => e.data.headline);
  const send = (headline: string) => t.send("idea", { fields: { headline }, captchaToken: "x" });

  beforeEach(async () => {
    t = await testPlugin(DESK);
    await t.turnOn();
    // Two at the same moment, so the id has to part them.
    await send("one");
    await send("two");
    t.clock.advance(1000);
    await send("three");
  });

  it("reads every entry once, newest first, to a last page without a cursor", async () => {
    const first = await page({ limit: "2" });
    const second = await page({ limit: "2", cursor: first.nextCursor ?? "" });
    expect(first.items).toHaveLength(2);
    expect(titles(first)[0]).toBe("three");
    expect([...titles(first), ...titles(second)].sort()).toEqual(["one", "three", "two"]);
    expect(second.nextCursor).toBeNull();
  });

  it("pages one status, also when an entry left it since the page before", async () => {
    const first = await page({ limit: "1", status: "new" });
    await setInboxStatus(t.deps, null, FORM, first.items[0]?.id ?? "", "used");
    const rest = await page({ status: "new", cursor: first.nextCursor ?? "" });
    expect(titles(rest).sort()).toEqual(["one", "two"]);
    expect(titles(await page({ status: "used" }))).toEqual(["three"]);
  });

  it("goes on past an entry that no longer fits the form", async () => {
    await t.deps.db.run("UPDATE desk_ideas SET data = '{}' WHERE data LIKE '%three%'");
    const first = await page({ limit: "1" });
    expect(first.items).toEqual([]);
    expect(titles(await page({ cursor: first.nextCursor ?? "" })).sort()).toEqual(["one", "two"]);
  });

  it("refuses a cursor it did not make and a page over the cap", async () => {
    await expect(page({ cursor: "x" })).rejects.toMatchObject({ code: "validation" });
    await expect(page({ limit: "51" })).rejects.toMatchObject({ code: "validation" });
  });
});

describe("a purge by inbox status", () => {
  const DAY = 86_400_000;
  let t: PluginTest;
  let form: FormStore<Idea>;
  beforeEach(async () => {
    const plugin = definePlugin({
      ...DESK,
      permissions: [],
      migrations: [{ id: "0001_ideas", sql: TABLE.replace("post_id TEXT", "post_id TEXT, status_at TEXT") }],
      setup(ctx) {
        form = ctx.forms.public({
          name: "idea",
          fields: Idea,
          table: "desk_ideas",
          inbox: { ...inbox, permission: "posts:read" },
        });
      },
    });
    t = await testPlugin(plugin);
    await t.turnOn();
    await t.send("idea", { fields: { headline: "Market moves" }, captchaToken: "x" });
  });
  const entryId = async () => (await listInboxEntries(t.deps, form))[0]?.id ?? "";
  const purge = () => purgeFormEntries(t.deps, form, 30, { status: "dismissed" });

  it("counts from the day the entry got the status, not from its arrival", async () => {
    t.clock.advance(40 * DAY);
    expect(await purge()).toBe(0); // old, but still new in the inbox
    await setInboxStatus(t.deps, null, form, await entryId(), "dismissed");
    t.clock.advance(20 * DAY);
    expect(await purge()).toBe(0);
    await setInboxStatus(t.deps, null, form, await entryId(), "dismissed"); // no change: the time stays
    t.clock.advance(11 * DAY);
    expect(await purge()).toBe(1);
    expect(await listInboxEntries(t.deps, form)).toEqual([]);
  });

  it("starts again when the entry is opened again, also through a claim", async () => {
    const id = await entryId();
    await claimInboxEntry(t.deps, null, form, id, { from: "new", to: "dismissed" });
    t.clock.advance(29 * DAY);
    await setInboxStatus(t.deps, null, form, id, "new");
    await claimInboxEntry(t.deps, null, form, id, { from: "new", to: "dismissed" });
    t.clock.advance(29 * DAY);
    expect(await purge()).toBe(0);
    t.clock.advance(2 * DAY);
    expect(await purge()).toBe(1);
  });

  it("counts from arrival for an entry that got its status before the table kept the time", async () => {
    await setInboxStatus(t.deps, null, { ...form, inbox: FORM.inbox }, await entryId(), "dismissed");
    t.clock.advance(31 * DAY);
    expect(await purge()).toBe(1);
  });

  it("ignores a status_at column of another table", async () => {
    const other = "CREATE TABLE memo_log (id TEXT PRIMARY KEY, status_at TEXT);";
    const memo = await testPlugin(desk({}, `${TABLE}\n--> statement-breakpoint\n${other}`, "memo"));
    await memo.turnOn();
    await memo.send("idea", { fields: { headline: "Market moves" }, captchaToken: "x" });
    const path = `/inbox/idea/entries/${(await entries(memo))[0]?.id}`;
    const changed = memo.admin("PUT", path, { actor: editor, body: { status: "dismissed" } });
    expect(await changed).toMatchObject({ status: "dismissed" });
  });

  it("refuses an unknown status and a table without the column", async () => {
    await expect(purgeFormEntries(t.deps, form, 30, { status: "gone" })).rejects.toThrow(/no status gone/);
    await expect(purgeFormEntries(t.deps, FORM, 30, { status: "used" })).rejects.toThrow(/status_at TEXT/);
  });
});
