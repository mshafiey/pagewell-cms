// Test-only: a small live website (two pages in two languages, a menu) to change in the preview.
import type { Role, SiteChange } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import { contentTestDeps, USER } from "../content.test-utils.js";
import { registerSiteVersion } from "../live/site-version.js";
import { createMenu } from "../menus/menus.service.js";
import { createPage, setHomePage } from "../pages/pages.service.js";
import { registerSearchIndex } from "../search/search.index.js";
import { updateSettings } from "../settings/settings.service.js";
import { changeSite, getSiteDraft, getSitePart } from "./site-draft.service.js";

export const as = (role: Role): Actor => ({ type: "user", userId: USER, role });
export const ai: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };
export const owner = as("owner");
export const blockId = (n: number) => `01JC0000000000000000000B${String(n).padStart(2, "0")}`;

const hero = (n: number, heading: string) => ({ id: blockId(n), type: "hero", data: { heading } });
const cta = (n: number, heading: string) => ({
  id: blockId(n),
  type: "cta",
  data: { heading, link: { label: "Go", href: "/en" } },
});

export async function createSiteEnv() {
  const t = await contentTestDeps();
  const { deps } = t;
  const env = { ...t, advance: (ms: number) => t.clock.advance(ms), dispose: () => {} };
  registerSiteVersion(deps);
  registerSearchIndex(deps);
  await updateSettings(deps, owner, {
    locales: ["en", "fa"],
    siteName: [
      { locale: "en", name: "Example" },
      { locale: "fa", name: "نمونه" },
    ],
  });
  const page = (slug: string, n: number) =>
    createPage(
      deps,
      owner,
      {
        translations: [
          { locale: "en", title: slug, slug, blocks: [hero(n, `Hello ${slug}`), cta(n + 1, "Visit us")] },
          // Other block ids than English, as pages made before sections were paired have.
          {
            locale: "fa",
            title: `fa ${slug}`,
            slug: `fa-${slug}`,
            blocks: [hero(n + 2, "سلام"), cta(n + 3, "بیایید")],
          },
        ],
      },
      { publish: true },
    );
  const home = await page("home", 10);
  const about = await page("about", 20);
  await setHomePage(deps, owner, home.id);
  const link = (id: string, label: string) => ({
    label,
    target: { kind: "page" as const, id },
    children: [],
  });
  const menu = await createMenu(deps, owner, {
    key: "main",
    locale: "en",
    items: [link(home.id, "Home"), link(about.id, "About")],
  });
  env.advance(60_000);

  /** Changes with the `rev` of every part as it is now, like a client that just looked. */
  const change = async (changes: SiteChange[], actor: Actor = owner) => {
    const keys = [`page:${home.id}`, `page:${about.id}`, "menu:main:en", "look", "texts", "theme"];
    for (const c of changes) if ("list" in c) keys.push(`list:${c.list}`);
    const seen: Record<string, string> = {};
    // A page that is not live any more has no `rev`.
    for (const key of keys) seen[key] = (await getSitePart(deps, owner, key).catch(() => null))?.rev ?? "";
    for (const part of (await getSiteDraft(deps, owner)).parts) seen[part.key] = part.rev;
    env.advance(1000);
    return changeSite(deps, actor, { changes, seen });
  };
  const read = async <T>(key: string) => (await getSitePart(deps, owner, key)).data as T;
  return { ...env, deps, home, about, menu, change, read };
}
export type SiteEnv = Awaited<ReturnType<typeof createSiteEnv>>;
