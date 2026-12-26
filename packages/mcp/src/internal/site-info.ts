import {
  getBusinessProfile,
  getSeoOverview,
  getSettings,
  installedApps,
  listMenus,
  loadAiFacts,
  pluginPageBases,
  webhookState,
} from "@pagewell/core";
import type { McpSiteInfoPart, Settings } from "@pagewell/schemas";
import type { McpCall } from "../tool.js";

/** The site name in its default language. */
export const siteNameOf = (s: Settings): string =>
  s.siteName.find((n) => n.locale === s.defaultLocale)?.name ?? s.siteName[0]?.name ?? "your site";

/** How public addresses are built, so the AI can write links and tell the owner where an item is. */
const SITE_ADDRESSES =
  "Public addresses, after siteUrl: home `/{language}/`; a page or a post `/{language}/{slug}/` (pages and posts share one slug space: a slug is used once per language); a category `/{language}/category/{slug}/`; search `/{language}/search/`. Each language has its own slug; the language switch opens the same item in the other language. Only published items have an address (`urls` in get_post, get_page and the lists).";

/** The published-items feed (ADR 0062): what another site or app reads to list this site's content. */
const FEED_NOTE =
  "Read-only JSON of what is published, for other sites and apps (for example a directory that lists this site): add `?locale={language}&type=post` (or `page`, or an app's type from `types` in the answer). Oldest change first, up to 50 per page: continue with `cursor` (the answer's `nextCursor`) or start at a time with `since`. Drafts never show.";

const MENUS_NOTE =
  "One menu per place (key) and language. You cannot change a menu yourself: change it with change_website (part menu:<place>:<language>); the owner applies it. A person can also change it by hand in the admin panel, under Settings, Menus.";

const APPS_NOTE =
  "Only the owner or an admin turns an app on or off and changes its settings, under Apps in the admin panel. A guide of an app is in get_guide while the app is on.";

const SEO_NOTE =
  "Read only. check_seo lists the gaps with their items and what you may do. AI access and ownership codes are the owner's to change in the admin panel, under Settings, Search engines and AI; the message to Bing and others (tellsSearchEngines) under Get found.";

// The draft is text nobody approved yet: the AI may update it, never write in its voice.
const NOT_APPROVED =
  'Not approved yet: read it only to update the draft. Write posts and pages with part "profile".';

const VOICE_KEYS = ["tone", "say", "neverSay", "example", "askFirst", "rules"] as const;

export type SiteSummary = Awaited<ReturnType<typeof summary>>;

async function summary(call: McpCall, settings: Settings) {
  const facts = await loadAiFacts(call.deps, call.actor);
  return {
    siteName: siteNameOf(settings),
    languages: settings.locales,
    defaultLanguage: settings.defaultLocale,
    businessProfile: facts.profileEmpty ? ("empty" as const) : ("filled" as const),
    profileDraftWaiting: facts.draftWaiting,
    notesWaiting: facts.openNotes,
    adminUrl: call.adminUrl,
    siteUrl: call.siteOrigin,
    addresses: SITE_ADDRESSES,
    // Read only: whether a webhook is set, its host, and the admin screen where the owner manages it.
    webhook: { ...(await webhookState(call.deps)), ownerSetsItAt: `${call.adminUrl}/webhook` },
    ...(call.siteOrigin && {
      publishedFeed: { url: new URL("/api/public/feed", call.siteOrigin).href, note: FEED_NOTE },
    }),
    apps: installedApps(settings.plugins),
    appsNote: APPS_NOTE,
    // The first address words of the apps' pages: a page or post slug that equals one is refused.
    appAddresses: pluginPageBases().map((p) => ({ address: `/{language}/${p.base}/`, shows: p.label })),
  };
}

/** The live site summary: name, languages, profile state, notes waiting and how addresses are built. */
export async function siteSummary(call: McpCall): Promise<SiteSummary> {
  return summary(call, (await getSettings(call.deps)).settings);
}

/** One part of what the AI may know about the site. Also served as MCP resources. */
export async function siteInfo(call: McpCall, part: McpSiteInfoPart): Promise<unknown> {
  const { deps, actor } = call;
  const { settings } = await getSettings(deps);
  if (part === "summary") return summary(call, settings);
  if (part === "menus") return { menus: await listMenus(deps, actor), note: MENUS_NOTE };
  if (part === "seo") return { ...(await getSeoOverview(deps, actor)), note: SEO_NOTE };
  const { live, draft, draftUpdatedAt } = await getBusinessProfile(deps, actor);
  if (part === "profile") return live;
  if (part === "profileDraft") {
    return draft
      ? { draft, draftUpdatedAt, note: NOT_APPROVED }
      : { draft: null, note: 'No draft is waiting. The profile in use is part "profile".' };
  }
  const voice = live.texts.map((t) => ({
    language: t.locale,
    ...Object.fromEntries(VOICE_KEYS.filter((k) => t[k] !== undefined).map((k) => [k, t[k]])),
  }));
  return { siteName: siteNameOf(settings), voice };
}
