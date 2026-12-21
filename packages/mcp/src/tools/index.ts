import type { McpTool } from "../tool.js";
import { MEDIA_TOOLS } from "./media.js";
import { PAGE_TOOLS } from "./pages.js";
import { POST_TOOLS } from "./posts.js";
import { PROPOSAL_TOOLS } from "./proposals.js";
import { REVIEW_TOOLS } from "./review.js";
import { SEO_TOOLS } from "./seo.js";
import { SITE_TOOLS } from "./site.js";
import { THEME_TOOLS } from "./theme.js";
import { WEBSITE_TOOLS } from "./website.js";

/**
 * The tools core offers every site, in a fixed order (AI apps cache the list). Each one only maps input to a
 * core service and shapes the answer: the services decide what an AI actor may do (drafts only, ADR 0007).
 */
export const CORE_TOOLS: readonly McpTool[] = [
  ...SITE_TOOLS,
  ...POST_TOOLS,
  ...PAGE_TOOLS,
  ...REVIEW_TOOLS,
  ...PROPOSAL_TOOLS,
  ...MEDIA_TOOLS,
  ...WEBSITE_TOOLS,
  ...THEME_TOOLS,
  ...SEO_TOOLS,
];
