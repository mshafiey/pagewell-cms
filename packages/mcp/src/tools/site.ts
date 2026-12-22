import {
  AppError,
  can,
  finishAiNote,
  getBusinessProfile,
  isUnderConstruction,
  listAiNotes,
  listPendingReviews,
  PAGES_GUIDE,
  readPluginDesign,
  saveBusinessDraft,
} from "@pagewell/core";
import {
  BUSINESS_GUIDE,
  composeWelcome,
  DESIGN_GUIDE,
  INTRO_ID,
  TOOLS_NOTE,
  welcomeState,
} from "@pagewell/knowledge";
import {
  BusinessAiDraftSchema,
  type BusinessProfile,
  DateTimeSchema,
  type DesignBlock,
  McpEmptyInputSchema,
  McpGuideInputSchema,
  McpIdInputSchema,
  McpSiteInfoInputSchema,
} from "@pagewell/schemas";
import { businessUrl, inboxUrl } from "../internal/answers.js";
import { siteInfo, siteSummary } from "../internal/site-info.js";
import { type McpCall, type McpTool, tool } from "../tool.js";

// Tools that let the AI explain itself, read the site and the owner's notes, and draft the profile.

async function getStarted(call: McpCall) {
  const site = await siteSummary(call);
  const profileEmpty = site.businessProfile === "empty";
  const interview = profileEmpty && can(call.actor, "business:edit_draft");
  // A new site has no look until its first theme: the AI designs it in the chat.
  const design = can(call.actor, "pages:edit") && (await isUnderConstruction(call.deps));
  const pending = await listPendingReviews(call.deps, call.actor);
  const waiting = pending.filter((item) => item.status === "waiting").length;
  const facts = {
    siteName: site.siteName,
    state: welcomeState({ profileEmpty, canInterview: interview, waiting }),
    waiting,
    inboxUrl: inboxUrl(call.adminUrl),
  };
  return {
    // The words for the owner, in each language of the site; the intro is for the AI itself.
    welcome: Object.fromEntries(site.languages.map((l) => [l, composeWelcome(l, facts)])),
    intro: call.guides[INTRO_ID]?.text,
    // An AI app can hold an old tool list; with the real one the AI can tell the owner to reconnect.
    tools: call.toolNames,
    toolsNote: TOOLS_NOTE,
    ...(interview && { businessInterview: BUSINESS_GUIDE.text }),
    ...(design && { designWizard: DESIGN_GUIDE.text }),
    site,
  };
}

/** The page blocks of the plugins that are on, after the core ones of the "pages" guide, one line each. */
function pluginBlocksText(blocks: readonly DesignBlock[]): string {
  if (blocks.length === 0) return "";
  const lines = blocks.map(
    (b) =>
      `- \`${b.kind}\` (${b.label}, from the ${b.plugin} plugin): ${b.description} Fields: ${b.fields}. Example data: ${JSON.stringify(b.sample)}${b.adds ? ` Filled in when drawn, from published content (do not set): ${b.adds}.` : ""}`,
  );
  return `\n\n## Blocks from plugins\nUsed like the blocks above. The plugin draws them until the theme has its own section-<kind>.html.\n${lines.join("\n")}\n`;
}

/** What the profile draft holds after a save, so the AI sees a list it replaced by mistake. */
function draftContents(draft: BusinessProfile) {
  return {
    languages: draft.texts.map(({ locale, ...fields }) => ({
      language: locale,
      texts: Object.keys(fields).filter((key) => typeof fields[key as keyof typeof fields] === "string"),
      listSizes: Object.fromEntries(
        Object.entries(fields).flatMap(([key, v]) => (Array.isArray(v) ? [[key, v.length]] : [])),
      ),
    })),
    documents: draft.documents.map((d) => d.title),
  };
}

const DRAFT_NOT_READ =
  'Not saved: a draft waits, and you have not read it as it is now (the owner may have changed it by hand). Read it (get_site_info part "profileDraft"), keep the owner\'s words, then send its `draftUpdatedAt` with only the parts to change.';

const SaveDraftInputSchema = BusinessAiDraftSchema.extend({
  draftUpdatedAt: DateTimeSchema.optional().describe(
    "Needed while a draft waits: its `draftUpdatedAt`, from get_site_info part profileDraft or your last save",
  ),
});

/** The owner can edit the waiting draft too (ADR 0073): words the AI has not read are never replaced. */
async function saveDraft(
  { draftUpdatedAt, ...part }: ReturnType<typeof SaveDraftInputSchema.parse>,
  call: McpCall,
) {
  const now = await getBusinessProfile(call.deps, call.actor);
  if (now.draft && now.draftUpdatedAt !== draftUpdatedAt) throw new AppError("conflict", DRAFT_NOT_READ);
  const view = await saveBusinessDraft(call.deps, call.actor, part);
  const shorter = view.shorter.map(
    (l) =>
      `${l.path}: ${l.from} → ${l.to} items. A list you send replaces the whole list; send all items again if you did not mean to remove ${l.from - l.to}.`,
  );
  return {
    saved: "draft",
    draftUpdatedAt: view.draftUpdatedAt,
    draftNowHolds: view.draft && draftContents(view.draft),
    ...(shorter.length > 0 && { warnings: shorter }),
    reviewUrl: businessUrl(call.adminUrl),
    tellTheOwner: "Open your site to check and approve it. Nothing is used until you approve.",
  };
}

export const SITE_TOOLS: McpTool[] = [
  tool({
    name: "get_started",
    readOnly: true,
    description:
      'Read first in a new chat, or when the owner asks what you can do. `welcome` is a short text for the owner, per site language: show it in their language. `intro` is for you: what you can do here, with examples. `designWizard` (a new site that visitors see as "under construction"): ask its questions and build the first theme draft.',
    input: McpEmptyInputSchema,
    handler: (_input, call) => getStarted(call),
  }),
  tool({
    name: "get_site_info",
    readOnly: true,
    description:
      'Facts about this site. part "summary" (default: languages, the public address and how page, post and category addresses are built; `appAddresses`: the words apps use, never a page or post slug), "profile" (Business and voice: read before you write), "brand" (tone, say / never say, example), "profileDraft" (the profile draft that waits for the owner: read it before you update it), "menus" (the live site menus with their links; change them with change_website) or "seo" (the "get found" score, AI access, which ownership codes are set; check_seo lists the gaps).',
    input: McpSiteInfoInputSchema.strict(),
    handler: ({ part }, call) => siteInfo(call, part),
  }),
  tool({
    name: "get_guide",
    readOnly: true,
    description:
      'Read one guide before you start: "write-post", "pages" (every page block and its fields, those of the site\'s plugins too), "content" (search first, lengths), "seo-review", "business", "design", or the writing pack for this kind of site ("pack-…"; the "get-started" guide lists them all).',
    input: McpGuideInputSchema,
    handler: async ({ id }, { guides, deps }) => {
      const guide = Object.hasOwn(guides, id) ? guides[id] : undefined;
      if (!guide)
        throw new AppError("not_found", `No guide "${id}". Guides: ${Object.keys(guides).join(", ")}`);
      if (id !== PAGES_GUIDE.id) return guide.text;
      return guide.text + pluginBlocksText((await readPluginDesign(deps)).blocks);
    },
  }),
  tool({
    name: "save_business_draft",
    description:
      "Save all or part of Business and voice as a DRAFT (after the business interview, or for an update). Send only the parts you have; a list you send replaces that whole list (while a draft waits, read it first with get_site_info part profileDraft and send its `draftUpdatedAt`: the owner may have changed it by hand), a document replaces the one with the same title (only the owner removes documents). The owner approves it in the admin panel: give them the link from the answer.",
    input: SaveDraftInputSchema,
    handler: saveDraft,
  }),
  tool({
    name: "list_ai_notes",
    readOnly: true,
    description:
      'Notes the owner left for you, oldest first. Start with these before anything else. A note with targetType post or page and a targetId is about that draft (often: the owner sent it back with this note); targetType profile with targetId "draft" is about the Business and voice draft. Make the change, then send the draft again (submit_for_review, or save_business_draft for the profile): every open note about that draft then closes by itself.',
    input: McpEmptyInputSchema,
    handler: (_input, { deps, actor }) => listAiNotes(deps, actor, { status: "open" }),
  }),
  tool({
    name: "mark_ai_note_done",
    description:
      "Mark one owner note done after you made the draft it asked for. A note about a sent-back proposal you will not send again: marking it done also takes that proposal off list_pending_reviews. Tell the owner what you did.",
    input: McpIdInputSchema,
    handler: ({ id }, { deps, actor }) => finishAiNote(deps, actor, id),
  }),
];
