import { describe, expect, it } from "vitest";
import { type ContentType, definePlugin, type ItemPublishCall } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import { aiAs, as, contentTestDeps } from "../content.test-utils.js";
import { itemReader } from "./items.public.js";
import { getItem, publishItem, saveItemDraft } from "./items.service.js";

// A recipe goes live only after somebody tasted exactly these words (ADR 0080).

type Recipe = { title: string; tastedBy?: string; tastedTitle?: string };
const KEYS = ["title", "tastedBy", "tastedTitle"];
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Recipe>)?.title === "string" &&
    Object.keys(v as object).every((k) => KEYS.includes(k))
      ? { success: true as const, data: v as Recipe }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

/** What a test does inside the check; reset by each test that sets it. */
let inCheck: ((call: ItemPublishCall<Recipe>) => unknown) | undefined;

const [plugin] = createPluginRegistry([
  definePlugin({
    id: "recipes",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Recipes", what: "Recipes.", adds: "a recipe list.", icon: "grid" },
    permissions: [
      { permission: "recipes:edit_draft", roles: ["owner", "editor", "ai_assistant"] },
      { permission: "recipes:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const rights = { edit: "recipes:edit_draft", publish: "recipes:publish" } as const;
      ctx.contentTypes.register<Recipe>({
        ...{ name: "recipe", label: "Recipes", fields, ...rights },
        serverFields: ["tastedBy", "tastedTitle"],
        serverFieldsOnSave: (stored, draft) =>
          stored.tastedTitle === draft.title ? ["tastedBy", "tastedTitle"] : [],
        async checkPublish(call) {
          await inCheck?.(call);
          const { tastedBy, title = "" } = call.item.data;
          return [
            ...(tastedBy ? [] : ["nobody tasted it"]),
            ...(title.length < 3 ? ["the title is short"] : []),
          ];
        },
      });
      ctx.contentTypes.register<Recipe>({
        ...{ name: "plain", label: "Plain recipes", fields, ...rights },
        serverFields: ["tastedBy"],
      });
    },
  }),
]);
const [type, plain] = (plugin?.contentTypes ?? []) as [ContentType, ContentType];

const body = (data: Record<string, unknown>, id?: string) => ({ locale: "en", slug: "soup", data, id });
const taste = (title: string) => ({ tastedBy: "Cook", tastedTitle: title });

/** A draft somebody tasted. */
async function tasted(title = "Soup") {
  const t = await contentTestDeps();
  const item = await saveItemDraft(t.deps, as("editor"), type, body({ title }), taste(title));
  t.clock.advance(1000);
  return { t, id: item.id, item };
}

describe("the server-only fields of a type", () => {
  it("are never taken from a save, of a person or the AI, for a new item or a stored one", async () => {
    const t = await contentTestDeps();
    for (const actor of [as("editor"), aiAs()]) {
      const slug = `soup-${actor.type}`;
      const forged = { title: "Soup", tastedBy: "Me" };
      const made = await saveItemDraft(t.deps, actor, plain, { ...body(forged), slug });
      expect(made.data).toEqual({ title: "Soup" });
      const again = await saveItemDraft(t.deps, actor, plain, { ...body(forged, made.id), slug });
      expect(again.data).toEqual({ title: "Soup" });
    }
  });

  it("stay as stored when a save leaves them out or sends others", async () => {
    const t = await contentTestDeps();
    const { id } = await saveItemDraft(t.deps, as("editor"), plain, body({ title: "Soup" }), {
      tastedBy: "Cook",
    });
    for (const data of [{ title: "Stew" }, { title: "Stew", tastedBy: "Me" }]) {
      const saved = await saveItemDraft(t.deps, aiAs(), plain, body(data, id));
      expect(saved.data).toEqual({ title: "Stew", tastedBy: "Cook" });
    }
  });

  it("follow the type's own rule on a save: other words need a new tasting, also when they change back", async () => {
    const { t, id } = await tasted();
    const save = async (title: string) =>
      (await saveItemDraft(t.deps, aiAs(), type, body({ title }, id))).data;
    expect(await save("Soup")).toEqual({ title: "Soup", ...taste("Soup") });
    expect(await save("Stew")).toEqual({ title: "Stew" });
    expect(await save("Soup")).toEqual({ title: "Soup" });
  });

  it("are written and cleared by plugin code for a person, never for the AI", async () => {
    const { t, id } = await tasted();
    await expect(
      saveItemDraft(t.deps, aiAs(), type, body({ title: "Soup" }, id), taste("Soup")),
    ).rejects.toMatchObject({ code: "forbidden" });
    const cleared = { tastedBy: undefined, tastedTitle: undefined };
    const saved = await saveItemDraft(t.deps, as("editor"), type, body({ title: "Soup" }, id), cleared);
    expect(saved.data).toEqual({ title: "Soup" });
    await expect(
      saveItemDraft(t.deps, as("editor"), type, body({ title: "Soup" }, id), { title: "Other" }),
    ).rejects.toThrow(/title is not in serverFields/);
  });
});

describe("server-only fields and the schema", () => {
  /** The plain type with another schema: as after an update of the plugin. */
  const withSchema = (parse: (data: Record<string, unknown>) => unknown, more = {}): ContentType => ({
    ...plain,
    ...more,
    fields: {
      safeParse: (v) => {
        const data = parse(v as Record<string, unknown>);
        if (data) return { success: true, data };
        return { success: false, error: { issues: [{ path: ["tastedBy"], message: "Not a known cook" }] } };
      },
    },
  });
  const knownCooks = withSchema((data) =>
    ["Chef", undefined].includes(data.tastedBy as string) ? data : null,
  );

  async function stored() {
    const t = await contentTestDeps();
    const { id } = await saveItemDraft(t.deps, as("editor"), plain, body({ title: "Soup" }), {
      tastedBy: "Cook",
    });
    return { t, id };
  }

  it("a stored value today's schema refuses is dropped, so the item can be saved", async () => {
    const { t, id } = await stored();
    const saved = await saveItemDraft(t.deps, as("editor"), knownCooks, body({ title: "Stew" }, id));
    expect(saved.data).toEqual({ title: "Stew" });
  });

  it("plugin code can write over a stored value today's schema refuses, and its own must fit", async () => {
    const { t, id } = await stored();
    const write = (tastedBy: string) =>
      saveItemDraft(t.deps, as("editor"), knownCooks, body({ title: "Stew" }, id), { tastedBy });
    await expect(write("Waiter")).rejects.toMatchObject({ code: "validation" });
    expect((await write("Chef")).data).toEqual({ title: "Stew", tastedBy: "Chef" });
  });

  it("a wrong field of the caller is a validation error, whatever is stored", async () => {
    const { t, id } = await stored();
    await expect(saveItemDraft(t.deps, as("editor"), plain, body({}, id))).rejects.toMatchObject({
      code: "validation",
      fields: { title: ["Required"] },
    });
  });

  it("a schema that fills one in from other data signs nothing off", async () => {
    const { t, id } = await stored();
    const filling = withSchema(({ by, ...data }) => (by ? { ...data, tastedBy: by } : data));
    const forged = { title: "Soup", by: "Me" };
    const made = await saveItemDraft(t.deps, aiAs(), filling, { ...body(forged), slug: "new" });
    expect(made.data).toEqual({ title: "Soup" });
    expect((await saveItemDraft(t.deps, aiAs(), filling, body(forged, id))).data).toEqual({ title: "Soup" });
    await expect(
      saveItemDraft(t.deps, as("editor"), filling, body(forged, id), { tastedBy: "Cook" }),
    ).rejects.toThrow(/changes the server-only field tastedBy/);
  });

  it("a default of the schema is allowed and is not stored as if somebody wrote it", async () => {
    const t = await contentTestDeps();
    const byDefault = withSchema((data) => ({ tastedBy: "nobody", ...data }));
    const saved = await saveItemDraft(t.deps, as("editor"), byDefault, body({ title: "Soup" }));
    expect(saved.data).toEqual({ title: "Soup" });
  });

  it("the rule on a save keeps or drops: it cannot bring in a value, and any other answer is an error", async () => {
    const { t, id } = await stored();
    const save = (serverFieldsOnSave: unknown) =>
      saveItemDraft(
        t.deps,
        aiAs(),
        withSchema((d) => d, { serverFieldsOnSave }),
        body({ title: "Soup" }, id),
      );
    const change = (stored: Recipe) => {
      stored.tastedBy = "Me";
      return ["tastedBy"];
    };
    expect((await save(change)).data).toEqual({ title: "Soup", tastedBy: "Cook" });
    for (const answer of [{ tastedBy: "Me" }, "tastedBy", undefined])
      await expect(save(() => answer)).rejects.toThrow(/must answer a list of texts/);
    await expect(save(() => ["title"])).rejects.toThrow(/title is not in serverFields/);
  });
});

describe("the publish check of a type", () => {
  it("lets nothing go live when it answers anything but a list of texts", async () => {
    const { t, id } = await tasted();
    const wrong = [
      false,
      true,
      null,
      undefined,
      "",
      {},
      new Set(["no"]),
      [false],
      [undefined],
      { length: 0 },
    ];
    for (const answer of wrong) {
      const broken = { ...type, checkPublish: () => answer } as unknown as ContentType;
      await expect(publishItem(t.deps, as("editor"), broken, id)).rejects.toThrow(
        /must answer a list of texts/,
      );
    }
    expect(await itemReader(t.deps.db).byIds(type, [id])).toEqual([]);
  });

  it("refuses with every reason and changes nothing", async () => {
    const t = await contentTestDeps();
    const { id } = await saveItemDraft(t.deps, as("editor"), type, body({ title: "So" }));
    await expect(publishItem(t.deps, as("editor"), type, id)).rejects.toMatchObject({
      code: "conflict",
      message: "This cannot go live yet: nobody tasted it; the title is short",
    });
    expect(await getItem(t.deps, as("editor"), type, id)).toMatchObject({ status: "draft" });
  });

  it("lets the item go live without reasons, and is not asked for a type without one", async () => {
    const { t, id } = await tasted();
    expect(await publishItem(t.deps, as("editor"), type, id)).toMatchObject({ status: "published" });
    const other = await saveItemDraft(t.deps, as("editor"), plain, body({ title: "S" }));
    expect(await publishItem(t.deps, as("editor"), plain, other.id)).toMatchObject({ status: "published" });
  });

  it("never lets a version go live that was saved while it ran", async () => {
    const { t, id } = await tasted();
    inCheck = () => saveItemDraft(t.deps, aiAs(), type, body({ title: "Stew" }, id));
    await expect(publishItem(t.deps, as("editor"), type, id)).rejects.toMatchObject({ code: "conflict" });
    inCheck = undefined;
    expect(await itemReader(t.deps.db).byIds(type, [id])).toEqual([]);
  });

  it("cannot change what goes live, and an error in it stops the publish", async () => {
    const { t, id } = await tasted();
    inCheck = () => {
      throw new Error("broken");
    };
    await expect(publishItem(t.deps, as("editor"), type, id)).rejects.toThrow("broken");
    inCheck = ({ item }) => {
      item.data.title = "Changed";
    };
    await publishItem(t.deps, as("editor"), type, id);
    inCheck = undefined;
    expect((await itemReader(t.deps.db).byIds(type, [id]))[0]?.data).toMatchObject({ title: "Soup" });
  });

  it("runs only for a person who may publish", async () => {
    const { t, id } = await tasted();
    let runs = 0;
    inCheck = () => runs++;
    await expect(publishItem(t.deps, aiAs(), type, id)).rejects.toMatchObject({ code: "forbidden" });
    inCheck = undefined;
    expect(runs).toBe(0);
  });
});
