import "@angular/compiler";
import { Injector, runInInjectionContext, signal } from "@angular/core";
import { of } from "rxjs";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../core/api";
import { ApiClient } from "../../core/api-client";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { ToastService } from "../../shared/ui/toast";
import { ListsStore } from "../lists/lists.store";
import { EditStore } from "./edit.store";
import { EditSteps } from "./edit-steps";
import { PartEditStore } from "./part-edit.store";

const PAGE = "01J00000000000000000000000";
const page = { translations: [{ locale: "en", title: "New page", slug: "page-7m80y7" }], blocks: [] };
const link = { label: "New page", target: { kind: "page", id: PAGE }, children: [] };
const title = (label: string) => [
  { op: "set_page" as const, page: PAGE, locale: "en" as const, fields: { title: label } },
  { op: "set_menu_item" as const, menu: "main" as const, locale: "en" as const, at: [0], item: { label } },
];

describe("the part a person edits", () => {
  let menuRev: string;
  const change = vi.fn();
  const apply = vi.fn(async () => undefined);
  const throwAway = vi.fn(async () => undefined);
  let store: PartEditStore;
  let steps: EditSteps;

  beforeEach(() => {
    menuRev = "m1";
    change.mockReset();
    apply.mockClear();
    throwAway.mockClear();
    const get = (url: string) =>
      of(
        url.includes("menu")
          ? { key: "menu:main:en", rev: menuRev, data: { items: [link] } }
          : { key: `page:${PAGE}`, rev: "p1", data: page },
      );
    const draft = {
      draft: signal({ parts: [{ key: `page:${PAGE}`, state: "new" }] }),
      change,
      apply,
      throwAway,
      askToApply: async () => ({ apply: [] }),
    };
    const edit = {
      preview: signal({ page: PAGE, seen: {} }),
      page: signal(PAGE),
      pages: signal([]),
      locale: signal("en"),
      refresh: async () => undefined,
      loadPages: async () => undefined,
    };
    const injector = Injector.create({
      providers: [
        { provide: ApiClient, useValue: { get } },
        { provide: SiteDraftStore, useValue: draft },
        { provide: EditStore, useValue: edit },
        { provide: ListsStore, useValue: { load: async () => undefined } },
        { provide: ToastService, useValue: { show: () => undefined } },
        { provide: PartEditStore, useFactory: () => store },
      ],
    });
    store = runInInjectionContext(injector, () => new PartEditStore());
    steps = runInInjectionContext(injector, () => new EditSteps());
  });

  it("renames a menu link only in the menu version its place was read from", async () => {
    await store.choose(`page:${PAGE}.title`);
    change.mockResolvedValue({ seen: { "menu:main:en": "m2", [`page:${PAGE}`]: "p2" } });
    store.type(title("Cakes"));
    menuRev = "theirs";
    await store.flush();
    expect(change.mock.calls[0]?.[1]).toMatchObject({ "menu:main:en": "m1" });
  });

  it("goes on from its own save when more words were typed meanwhile", async () => {
    await store.choose(`page:${PAGE}.title`);
    change.mockImplementationOnce(async () => {
      store.type(title("Cakes and tea"));
      return { seen: { "menu:main:en": "m2", [`page:${PAGE}`]: "p2" } };
    });
    change.mockResolvedValue({ seen: {} });
    store.type(title("Cakes"));
    await store.flush();
    await store.flush();
    expect(change.mock.calls[1]?.[1]).toMatchObject({ "menu:main:en": "m2" });
  });

  it("applies nothing while the last words are refused, also on a second try", async () => {
    await store.choose(`page:${PAGE}.title`);
    change.mockRejectedValue(new ApiError(400, "validation", "No", { title: ["Too long"] }));
    store.type(title("x"));
    await steps.apply();
    await steps.apply();
    expect(apply).not.toHaveBeenCalled();
    expect(steps.failure()).toMatch(/not saved yet/);

    change.mockResolvedValue({ seen: {} });
    store.type(title("Cakes"));
    await steps.apply();
    expect(apply).toHaveBeenCalledOnce();
  });

  it("throws everything away also with refused words", async () => {
    await store.choose(`page:${PAGE}.title`);
    change.mockRejectedValue(new ApiError(400, "validation", "No", { title: ["Too long"] }));
    store.type(title("x"));
    await steps.throwAway();
    expect(throwAway).toHaveBeenCalledOnce();
  });
});
