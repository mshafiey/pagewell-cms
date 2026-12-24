import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import type { SiteSettings } from "../core/site-locales";
import { aiForm, aiInput, codesForm, codesInput, isChanged, onTopOf } from "./search-form";
import { SettingsEditor } from "./settings-editor";

const RULES = {
  fill: (settings: SiteSettings) => ({ ...codesForm(settings), ...aiForm(settings) }),
  ...{ isChanged, onTopOf, problems: () => ({}) },
  input: (form: ReturnType<typeof codesForm> & ReturnType<typeof aiForm>) => ({
    ...codesInput(form),
    ...aiInput({ search: form.search, training: form.training }),
  }),
};

/** A site whose settings answer each save, as the server does. */
function site() {
  let settings: Record<string, unknown> = {
    siteName: [{ locale: "en", name: "Example" }],
    locales: ["en"],
    defaultLocale: "en",
  };
  const save = (input: object) => {
    settings = { ...settings, ...input };
  };
  let beforeAnswer = () => {};
  const api = new Api(async (_path, init) => {
    if (init.method === "PUT") {
      save(JSON.parse(String(init.body)));
      beforeAnswer();
    }
    return Response.json({ version: "1", settings });
  });
  return { api, save, now: () => settings, onSave: (run: () => void) => (beforeAnswer = run) };
}

async function editor(api: Api) {
  const edit = new SettingsEditor(api, RULES);
  await edit.load();
  const type = (change: object) => edit.patch(change);
  return { edit, type };
}

describe("a settings form", () => {
  it("is unsaved after a change and saved after the save", async () => {
    const { edit, type } = await editor(site().api);
    expect(edit.unsaved()).toBe(false);
    type({ training: true });
    expect(edit.unsaved()).toBe(true);
    await edit.save();
    expect([edit.unsaved(), edit.notice(), edit.form()?.training]).toEqual([false, "Saved.", true]);
  });

  it("keeps a change that another person saved while this form was open", async () => {
    const { api, save, now } = site();
    const { edit, type } = await editor(api);
    save({ verification: { bing: "0123ABCD" } });
    type({ google: "abcdefgh" });
    await edit.save();
    expect(now().verification).toEqual({ google: "abcdefgh", bing: "0123ABCD" });
    expect(edit.form()?.bing).toBe("0123ABCD");
  });

  it("keeps what was typed while the save ran, still unsaved", async () => {
    const { api, onSave } = site();
    const { edit, type } = await editor(api);
    type({ google: "abcdefgh" });
    onSave(() => type({ google: "abcdefgh-2" }));
    await edit.save();
    expect(edit.form()?.google).toBe("abcdefgh-2");
    expect(edit.unsaved()).toBe(true);
  });

  it("counts two changes made before the screen drew the first one", async () => {
    const { edit } = await editor(site().api);
    edit.change((form) => ({ ...form, google: "abcdefgh" }));
    edit.change((form) => ({ ...form, bing: "0123ABCD" }));
    expect(edit.form()).toMatchObject({ google: "abcdefgh", bing: "0123ABCD" });
  });

  it("reads the settings again after a save elsewhere, and keeps what is typed", async () => {
    const { api, save } = site();
    const { edit, type } = await editor(api);
    type({ google: "abcdefgh" });
    save({ verification: { bing: "0123ABCD" } });
    await edit.readAgain();
    expect(edit.form()).toMatchObject({ google: "abcdefgh", bing: "0123ABCD" });
    expect(edit.unsaved()).toBe(true);
  });

  it("keeps the words and says so when the save fails", async () => {
    const api = new Api(async (_path, init) =>
      init.method === "PUT"
        ? Response.json({}, { status: 500 })
        : Response.json({ version: "1", settings: { siteName: [], locales: ["en"], defaultLocale: "en" } }),
    );
    const { edit, type } = await editor(api);
    type({ google: "abcdefgh" });
    await edit.save();
    expect([edit.error(), edit.form()?.google, edit.unsaved()]).toEqual([
      "Could not save. Try again.",
      "abcdefgh",
      true,
    ]);
  });
});
