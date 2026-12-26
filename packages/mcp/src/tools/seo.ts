import { checkSeoGaps, type SeoGapKind } from "@pagewell/core";
import { McpEmptyInputSchema } from "@pagewell/schemas";
import { type McpTool, tool } from "../tool.js";

// The SEO audit for the owner's AI (read only). Each gap says what the AI may do about it: content as a
// draft or a proposal the owner approves; settings only by telling the owner (red line 1).

/** What the AI may do about each gap. */
export const SEO_FIXES: Readonly<Record<SeoGapKind, string>> = {
  nothing_published: "Nothing is published yet. Help the owner write a first post or page draft.",
  ai_search_off:
    "AI answer tools may not read the site. Only the owner or an admin turns this on, in the admin panel under Settings, Search engines and AI; say what it does and let them decide.",
  no_ownership_code:
    "No Google or Bing ownership code is set. The owner gets one from Google Search Console or Bing Webmaster Tools and saves it in the admin panel under Settings, Search engines and AI. You cannot set it.",
  missing_description:
    "Write a search description (seoDescription, at most 160 characters) per item and language: for a live post send it with propose_change, for a draft with update_draft_post, for a page with change_website.",
  long_without_summary:
    "Write a short summary of these long posts: propose_change for a live post, update_draft_post for a draft.",
  photo_without_alt:
    "Write what is in the photo per language: update_media_alt for a photo you uploaded that nothing live shows; for any other photo give the owner the text to paste in the admin panel (Photos).",
};

export const SEO_TOOLS: McpTool[] = [
  tool({
    name: "check_seo",
    readOnly: true,
    description:
      'Check how well the live site can be found by search engines and AI answer tools. Gives the "get found" score, AI access (search, training), which ownership codes are set, whether Bing and others hear of each changed page (`tellsSearchEngines`), and the gaps: each with a count, up to 10 items (type, id, language, title) and `fix`, what you may do about it. You never change AI access, the codes or this message: content fixes are drafts or proposals the owner approves. Read get_guide "seo-review" first.',
    input: McpEmptyInputSchema,
    handler: async (_input, { deps, actor }) => {
      const audit = await checkSeoGaps(deps, actor);
      return { ...audit, gaps: audit.gaps.map((g) => ({ ...g, fix: SEO_FIXES[g.kind] })) };
    },
  }),
];
