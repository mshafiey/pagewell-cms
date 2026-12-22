import { describe, expect, it } from "vitest";
import { users } from "../db/schema/index.js";
import { createTestDeps } from "../testing/index.js";
import type { PluginContext, PluginDefinition } from "./contract.js";
import { ai, author, editor, tiny, titled, turnOn, USER } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { listPlugins } from "./runtime.js";

const FIELDS = [{ key: "title", label: "Title", kind: "text" as const }];

const thing = (ctx: PluginContext, id: string) =>
  ctx.contentTypes.register({
    name: "thing",
    label: "Things",
    fields: titled,
    edit: `${id}:edit_draft`,
    publish: `${id}:publish`,
  });

const withScreen = (id: string, screen: (ctx: PluginContext) => void): PluginDefinition => ({
  ...tiny(id),
  setup: screen,
});

const [screeny] = createPluginRegistry([
  withScreen("screeny", (ctx) =>
    ctx.screens.add({ name: "things", label: "Things", type: thing(ctx, "screeny"), fields: FIELDS }),
  ),
]);

/** A site with the plugin on and the person of the tests, whom an older version names as its author. */
async function siteWithPerson() {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "one", displayName: "One", createdAt: t.clock.now() });
  await turnOn(t, "screeny");
  return t;
}

const call = async (method: string, path: string, actor = editor, body?: unknown) => {
  const route = screeny?.adminRoutes.find((r) => r.method === method && r.path === path);
  if (!route) throw new Error(`no route ${method} ${path}`);
  return {
    route,
    run: (deps: Parameters<typeof route.run>[0]["deps"], params = {}) =>
      route.run({ body, params, deps, actor }),
  };
};

describe("plugin schema screens", () => {
  it("add a list, read, save, publish and unpublish route with the type's permissions", () => {
    expect(screeny?.adminRoutes.map((r) => `${r.method} ${r.path} ${r.permission}`)).toEqual([
      "GET /settings settings:manage",
      "PUT /settings settings:manage",
      "GET /screens/things/items screeny:edit_draft",
      "GET /screens/things/items/:id screeny:edit_draft",
      "POST /screens/things/items screeny:edit_draft",
      "POST /screens/things/items/:id/publish screeny:publish",
      "POST /screens/things/items/:id/unpublish screeny:publish",
      "GET /screens/things/items/:id/revisions screeny:edit_draft",
      "POST /screens/things/items/:id/revisions/:revisionId/restore screeny:edit_draft",
      "GET /screens/things/trash screeny:publish",
      "POST /screens/things/items/:id/trash screeny:publish",
      "POST /screens/things/items/:id/restore screeny:publish",
      "DELETE /screens/things/items/:id screeny:publish",
    ]);
  });

  it("are listed for the admin panel only while the plugin is on", () => {
    const registry = screeny ? [screeny] : [];
    expect(listPlugins(registry, {})[0]?.screens).toEqual([]);
    expect(listPlugins(registry, { screeny: "on" })[0]?.screens).toEqual([
      { name: "things", label: "Things", fields: FIELDS },
    ]);
  });

  it("save a draft, list it with the site's languages and publish it", async () => {
    const t = await createTestDeps();
    await turnOn(t, "screeny");
    const save = await call("POST", "/screens/things/items", editor, {
      locale: "en",
      slug: "one",
      data: { title: "One" },
    });
    const made = (await save.run(t.deps)) as { id: string; status: string };
    expect(made.status).toBe("draft");
    const list = (await (await call("GET", "/screens/things/items")).run(t.deps)) as {
      items: unknown[];
      locales: string[];
      page: unknown;
    };
    expect(list.items).toHaveLength(1);
    // A type without a public page: its drafts get no guest preview link.
    expect(list.page).toBeNull();
    expect(list.locales.length).toBeGreaterThan(0);
    const publish = await call("POST", "/screens/things/items/:id/publish");
    expect(await publish.run(t.deps, { id: made.id })).toMatchObject({ status: "published" });
  });

  it("move an item to the trash, put it back and delete it for good", async () => {
    const t = await createTestDeps();
    await turnOn(t, "screeny");
    const run = async (method: string, path: string, params = {}, body?: unknown) =>
      (await call(method, `/screens/things${path}`, editor, body)).run(t.deps, params);
    const body = { locale: "en", slug: "one", data: { title: "One" } };
    const { id } = (await run("POST", "/items", {}, body)) as { id: string };
    await run("POST", "/items/:id/trash", { id });
    expect(await run("GET", "/trash")).toMatchObject({ items: [{ id }] });
    await run("POST", "/items/:id/restore", { id });
    expect(await run("GET", "/items")).toMatchObject({ items: [{ id }] });
    await run("POST", "/items/:id/trash", { id });
    await run("DELETE", "/items/:id", { id });
    expect(await run("GET", "/trash")).toEqual({ items: [] });
  });

  it("list the older versions and bring one back over the draft the person saw", async () => {
    const t = await siteWithPerson();
    const run = async (method: string, path: string, params = {}, body?: unknown) =>
      (await call(method, `/screens/things/items${path}`, editor, body)).run(t.deps, params);
    const body = { locale: "en", slug: "one", data: { title: "One" } };
    const { id, updatedAt } = (await run("POST", "", {}, body)) as { id: string; updatedAt: string };
    t.clock.advance(1000);
    await run("POST", "", {}, { ...body, id, data: { title: "Two" } });
    const [version] = (await run("GET", "/:id/revisions", { id })) as { id: string }[];
    const back = (baseRevision?: string) =>
      run("POST", "/:id/revisions/:revisionId/restore", { id, revisionId: version?.id }, { baseRevision });
    await expect(back(updatedAt)).rejects.toMatchObject({ code: "conflict" });
    expect(await back()).toMatchObject({ id, data: { title: "One" } });
  });

  it("publish only the version the person saw", async () => {
    const t = await siteWithPerson();
    const body = { locale: "en", slug: "one", data: { title: "One" } };
    const made = (await (await call("POST", "/screens/things/items", editor, body)).run(t.deps)) as {
      id: string;
      updatedAt: string;
    };
    t.clock.advance(1000);
    await (await call("POST", "/screens/things/items", ai, { id: made.id, ...body })).run(t.deps);
    const publish = (sent: unknown) => call("POST", "/screens/things/items/:id/publish", editor, sent);
    const old = await publish({ baseRevision: made.updatedAt });
    await expect(old.run(t.deps, { id: made.id })).rejects.toMatchObject({ code: "conflict" });
    const wrong = await publish({ baseRevision: "yesterday" });
    await expect(wrong.run(t.deps, { id: made.id })).rejects.toMatchObject({ code: "validation" });
  });

  it("check the plugin is on, the permission and the type's schema", async () => {
    const t = await createTestDeps();
    const list = await call("GET", "/screens/things/items", author);
    await expect(list.run(t.deps)).rejects.toMatchObject({ code: "not_found" });
    await turnOn(t, "screeny");
    await expect(list.run(t.deps)).rejects.toMatchObject({ code: "forbidden" });
    const bad = await call("POST", "/screens/things/items", editor, { locale: "en", slug: "x", data: {} });
    await expect(bad.run(t.deps)).rejects.toMatchObject({ code: "validation" });
    const save = await call("POST", "/screens/things/items", ai, {
      locale: "en",
      slug: "y",
      data: { title: "Y" },
    });
    const made = (await save.run(t.deps)) as { id: string };
    const publish = await call("POST", "/screens/things/items/:id/publish", ai);
    await expect(publish.run(t.deps, { id: made.id })).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuse at start a field only the plugin's code writes", () => {
    const setup = (ctx: PluginContext) => {
      const type = {
        ...{ name: "thing", label: "Things", fields: titled },
        serverFields: ["title" as const],
      };
      const rights = { edit: "locked:edit_draft", publish: "locked:publish" } as const;
      const registered = ctx.contentTypes.register({ ...type, ...rights });
      ctx.screens.add({ name: "things", label: "Things", type: registered, fields: FIELDS });
    };
    expect(() => createPluginRegistry([withScreen("locked", setup)])).toThrow(/title is a server-only field/);
  });

  it("refuse at start a bad screen, another plugin's type, repeated keys and parts of the wrong kind", () => {
    const make = (screen: (ctx: PluginContext, id: string) => void) => {
      const id = `bad${Math.random().toString(36).slice(2, 8)}`;
      return () => createPluginRegistry([withScreen(id, (ctx) => screen(ctx, id))]);
    };
    const add =
      (fields: unknown, name = "things") =>
      (ctx: PluginContext, id: string) =>
        ctx.screens.add({ name, label: "Things", type: thing(ctx, id), fields: fields as typeof FIELDS });
    expect(make(add(FIELDS, "Bad Name"))).toThrow(/invalid screen/);
    expect(make(add([...FIELDS, ...FIELDS]))).toThrow(/used twice/);
    expect(make(add([{ key: "a", label: "A", kind: "choice" }]))).toThrow(/choices go with choice/);
    expect(make(add([{ key: "a", label: "A", kind: "text", choices: ["x"] }]))).toThrow(
      /choices go with choice/,
    );
    const list = { key: "tags", label: "Tags", kind: "list" };
    expect(make(add([list]))).toThrow(/item goes with list/);
    expect(make(add([{ ...list, item: "choice" }]))).toThrow(/choices go with choice/);
    expect(make(add([{ key: "a", label: "A", kind: "text", maxItems: 2 }]))).toThrow(
      /maxItems goes with list/,
    );
    expect(make(add([{ key: "a", label: "A", kind: "group" }]))).toThrow(/fields go with group/);
    const pair = [
      { key: "b", label: "B", kind: "text" },
      { key: "b", label: "B", kind: "text" },
    ];
    expect(make(add([{ key: "a", label: "A", kind: "group", fields: pair }]))).toThrow(/used twice/);
    const nested = [{ key: "b", label: "B", kind: "group", fields: [pair[0]] }];
    expect(make(add([{ key: "a", label: "A", kind: "group", fields: nested }]))).toThrow(/invalid screen/);
    const foreign = {
      id: "other:thing",
      label: "X",
      fields: titled,
      edit: "pages:edit",
      publish: "pages:publish",
    };
    expect(make((ctx) => ctx.screens.add({ name: "x", label: "X", type: foreign, fields: FIELDS }))).toThrow(
      /register its content type first/,
    );
  });
});
