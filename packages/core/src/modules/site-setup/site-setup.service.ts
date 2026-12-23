import type { Locale, MenuItem, Page, SiteSetupInput } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { type Db, runBatch } from "../../db/db.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { createHooks } from "../../hooks.js";
import { recordAudit } from "../audit/audit.service.js";
import { createMenu } from "../menus/menus.service.js";
import { createPage } from "../pages/pages.service.js";
import { indexRows } from "../search/search.index.js";
import { indexInsertStatements } from "../search/search.repo.js";
import { updateSettings } from "../settings/settings.service.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import { frontPageWords } from "./front-page.service.js";
import { HOME, STARTERS, starterSlug } from "./site-setup.starters.js";

// First-time setup: one request answers the questions (name, languages, type, samples). Owner
// only, people only, and only on a new site with no content, so it never overwrites real work.
// Built from the services, so every part keeps its own checks and audit entry.

/** Loads sample content of a site type into the empty site. The sample-content module provides it. */
export type StartSamples = (deps: Deps, actor: Actor, type: SiteSetupInput["type"]) => Promise<void>;

/** A site with a row in any of these is not new. No bound values: one fixed statement. */
const CONTENT = ["posts", "pages", "categories", "tags", "menus", "lists", "media", "redirects"];
const hasContent = sql.raw(CONTENT.map((t) => `EXISTS (SELECT 1 FROM ${t})`).join(" OR "));

async function siteHasContent(db: Db): Promise<boolean> {
  const [row] = await db.all<{ n: number }>(sql`SELECT (${hasContent}) AS n`);
  return row?.n === 1;
}

/** The human check refuses AI clients, even one acting for the owner. */
function requireOwner(actor: Actor): void {
  requireHumanPermission(actor, "settings:manage");
  if (actor.role !== "owner") throw new AppError("forbidden", "Only the site owner can set up the site");
}

/**
 * Sets the site name in every language and the languages (first = default). With samples, the
 * sample content fills the site; without, the starting pages and a main menu per language are
 * made, and the site shows "under construction" until its first theme.
 */
export async function setupSite(
  deps: Deps,
  actor: Actor,
  input: SiteSetupInput,
  startSamples?: StartSamples,
): Promise<void> {
  requireOwner(actor);
  if (input.samples && !startSamples) throw new AppError("conflict", "Sample content is not available here");
  if (await siteHasContent(deps.db)) {
    throw new AppError("conflict", "The setup is only for a new site with no content yet");
  }
  await updateSettings(deps, actor, {
    siteName: input.locales.map((locale) => ({ locale, name: input.name })),
    locales: input.locales,
    defaultLocale: input.locales[0],
    ...(!input.samples && { construction: true }),
  });
  if (input.samples && startSamples) {
    await startSamples(deps, actor, input.type);
  } else {
    // Settings are not content: if a later write fails, the site is still new and setup can run again.
    await createStarter(deps, actor, input);
    await emitSiteChanged(deps, "content", actor);
  }
  const meta = { type: input.type, samples: input.samples };
  await recordAudit(deps, actor, { action: "site.setup", targetType: "site", meta });
}

/**
 * The starting pages (published) and a main menu per language. Their publish hooks would cost
 * several queries per page, so the pages are made without listeners; one batch adds all their
 * search rows and the final `site:changed` makes cached pages stale. A new site has no old rows.
 */
async function createStarter(deps: Deps, actor: Actor, input: SiteSetupInput) {
  const quiet: Deps = { ...deps, hooks: createHooks(deps.log) };
  const home = await createPage(
    quiet,
    actor,
    { translations: frontPageWords(input.locales) },
    { publish: true, home: true },
  );
  const pages: Page[] = [];
  for (const p of STARTERS[input.type]) {
    const translations = input.locales.map((locale) => {
      const text = p.t[locale];
      const blocks = text.blocks.map((b) => ({ ...b, id: deps.ids.newId() }));
      return { locale, title: text.title, slug: starterSlug(text, locale), blocks };
    });
    pages.push(await createPage(quiet, actor, { translations }, { publish: true }));
  }
  const rows = [home, ...pages].map((page) => ({
    type: "page" as const,
    id: page.id,
    rows: indexRows(page),
  }));
  await runBatch(deps.db, indexInsertStatements(deps.db, rows));
  for (const locale of input.locales) await createMainMenu(deps, actor, locale, pages);
}

function createMainMenu(deps: Deps, actor: Actor, locale: Locale, pages: Page[]) {
  const home: MenuItem = {
    label: HOME.t[locale].title,
    target: { kind: "url", href: `/${locale}/` },
    children: [],
  };
  const links = pages.map(
    (page): MenuItem => ({
      label: page.translations.find((t) => t.locale === locale)?.title ?? "",
      target: { kind: "page", id: page.id },
      children: [],
    }),
  );
  return createMenu(deps, actor, { key: "main", locale, items: [home, ...links] });
}
