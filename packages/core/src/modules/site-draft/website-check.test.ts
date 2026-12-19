import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NO_MENU_LINK, NOT_IN_LANGUAGE } from "./site-check.js";
import { createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";
import { checkWebsite } from "./website-check.service.js";

let env: SiteEnv;
beforeEach(async () => {
  env = await createSiteEnv();
}, 30_000);
afterEach(() => env?.dispose());

// The AI's Check per language, on pages the preview changed.
describe("check_website", () => {
  it("never names the home page, also after it changed in the preview", async () => {
    const { home, about } = env;
    await env.change([
      { op: "set_page", page: home.id, locale: "en", fields: { title: "Start" } },
      { op: "remove_menu_item", menu: "main", locale: "en", at: [0] },
    ]);
    const checks = await checkWebsite(env.deps, owner);
    expect(checks["en"]?.map((c) => c.id)).not.toContain(home.id);
    expect(checks["fa"]).toContainEqual({ id: about.id, name: "fa about", note: NO_MENU_LINK });
  });

  it("names a page the preview has in one language only as not in the other", async () => {
    const { about } = env;
    const page = (await env.read<{ translations: object[] }>(`page:${about.id}`)).translations;
    await env.change([{ op: "replace_page", page: about.id, translations: [page[0]] as never }]);
    const checks = await checkWebsite(env.deps, owner);
    expect(checks["fa"]).toContainEqual({ id: about.id, name: "about", note: NOT_IN_LANGUAGE });
  });
});
