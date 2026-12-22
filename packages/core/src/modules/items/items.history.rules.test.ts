import { beforeEach, describe, expect, it } from "vitest";
import { type ContentType, definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { findRevisionSnapshot } from "../posts/revisions.repo.js";
import { listItemRevisions, restoreItemRevision } from "./items.history.js";
import { publishItem, saveItemDraft } from "./items.service.js";

// Older versions of a type with server-only fields (ADR 0079, ADR 0080): `ok` is a sign-off.

type Text = { title: string; ok?: string };
const fields = { safeParse: (v: unknown) => ({ success: true as const, data: v as Text }) };
const [plugin] = createPluginRegistry([
  definePlugin({
    id: "signed",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Signed", what: "Signed texts.", adds: "a list of texts.", icon: "grid" },
    permissions: [
      { permission: "signed:edit", roles: ["owner", "editor"] },
      { permission: "signed:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const rules = { fields, edit: "signed:edit", publish: "signed:publish", serverFields: ["ok"] } as const;
      ctx.contentTypes.register<Text>({
        ...{ name: "ending", label: "Sign-off ends with new words", ...rules },
        serverFieldsOnSave: () => [],
        checkPublish: ({ item }) => (item.data.ok ? [] : ["nobody signed it"]),
      });
      ctx.contentTypes.register<Text>({ name: "staying", label: "Value stays", ...rules });
    },
  }),
]);
const [ending, staying] = (plugin?.contentTypes ?? []) as [ContentType, ContentType];
const editor = as("editor");

let t: TestDeps;
beforeEach(async () => {
  t = await contentTestDeps();
});

function save(type: ContentType, title: string, server?: { ok: string | undefined }, id?: string) {
  t.clock.advance(1000);
  return saveItemDraft(t.deps, editor, type, { id, locale: "en", slug: "text", data: { title } }, server);
}

/** The data of the versions kept of an item, the newest first. */
async function kept(type: ContentType, id: string) {
  const list = await listItemRevisions(t.deps, editor, type, id);
  const snapshots = list.map((v) => findRevisionSnapshot(t.deps.db, "item", id, v.id));
  return (await Promise.all(snapshots)).map((s) => (s as { data: Text }).data);
}

async function bringBackNewest(type: ContentType, id: string) {
  const [version] = await listItemRevisions(t.deps, editor, type, id);
  t.clock.advance(1000);
  return (await restoreItemRevision(t.deps, editor, type, id, version?.id ?? "")).data;
}

describe("older versions of a type with server-only fields", () => {
  it("an old sign-off is kept in the version and never comes back with it", async () => {
    const { id } = await save(ending, "Old", { ok: "Editor" });
    await save(ending, "New", undefined, id);
    expect(await kept(ending, id)).toEqual([{ title: "Old", ok: "Editor" }]);
    expect(await bringBackNewest(ending, id)).toEqual({ title: "Old" });
    await expect(publishItem(t.deps, editor, ending, id)).rejects.toMatchObject({ code: "conflict" });
  });

  it("with serverFieldsOnSave, bringing a version back ends the sign-off of now", async () => {
    const { id } = await save(ending, "Old");
    await save(ending, "New", { ok: "Editor" }, id);
    expect(await bringBackNewest(ending, id)).toEqual({ title: "Old" });
  });

  it("without it, the value of now stays, not the one of the version", async () => {
    const { id } = await save(staying, "Old", { ok: "First" });
    await save(staying, "New", { ok: "Second" }, id);
    expect(await bringBackNewest(staying, id)).toEqual({ title: "Old", ok: "Second" });
  });

  it("a save that only drops the sign-off is a change, the same save again is not", async () => {
    const { id } = await save(ending, "Same", { ok: "Editor" });
    await save(ending, "Same", undefined, id);
    await save(ending, "Same", undefined, id);
    expect(await kept(ending, id)).toEqual([{ title: "Same", ok: "Editor" }]);
  });
});
