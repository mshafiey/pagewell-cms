import { changePageBlocks, createPage, getPage, listPages, pageOutline, updatePage } from "@pagewell/core";
import {
  McpCreatePageInputSchema,
  McpGetPageInputSchema,
  McpUpdateDraftPageInputSchema,
  PageListQuerySchema,
} from "@pagewell/schemas";
import {
  editorUrl,
  ownerUrl,
  pageListItem,
  publicUrls,
  updateWarnings,
  writeAnswer,
} from "../internal/answers.js";
import { pageWarnings } from "../internal/content-warnings.js";
import { assertProfileAsked } from "../internal/profile-first.js";
import { type McpTool, tool } from "../tool.js";
import { ANSWERS, READ_FIRST } from "./texts.js";

const listPagesTool = tool({
  name: "list_pages",
  readOnly: true,
  description:
    "List pages (drafts included), newest edit first: id, status, isHome, dates, title, slug (no blocks; read one with get_page), and `urls` (the public address per language) when published. `q` searches titles only; for text inside published pages use search_content. Pass `cursor` from `nextCursor` for more.",
  input: PageListQuerySchema.strict(),
  handler: async (query, { deps, actor, siteOrigin }) => {
    const page = await listPages(deps, actor, query);
    const items = page.items.map((p) => ({ ...pageListItem(p), ...publicUrls(siteOrigin, p) }));
    return { items, nextCursor: page.nextCursor };
  },
});

const getPageTool = tool({
  name: "get_page",
  readOnly: true,
  description:
    'Read one page with all its translations and blocks (always JSON; pages have no Markdown form). For a long page, `as: "outline"` gives one line per block instead (`<id> <type> [hidden]: <first text>`): enough to pick the block to change with update_draft_page `changes`. A published one also has `urls`: its public address per language.',
  input: McpGetPageInputSchema.strict(),
  handler: async ({ id, as }, { deps, actor, siteOrigin }) => {
    const page = await getPage(deps, actor, id);
    return { ...(as === "outline" ? pageOutline(page) : page), ...publicUrls(siteOrigin, page) };
  },
});

const createPageTool = tool({
  name: "create_draft_page",
  description: `Create a new page as a draft. A person reviews and publishes it in the admin panel. Block types and their exact fields: get_guide "pages". ${ANSWERS} ${READ_FIRST}`,
  input: McpCreatePageInputSchema,
  handler: async ({ skipProfile, ...input }, { deps, actor, adminUrl }) => {
    await assertProfileAsked(deps, actor, skipProfile);
    const page = await createPage(deps, actor, input);
    const warnings = await pageWarnings(deps, actor, page);
    return writeAnswer(page, input, editorUrl(adminUrl, "page", page.id), warnings);
  },
});

const updatePageTool = tool({
  name: "update_draft_page",
  description: `Change a page that is a draft or waits for review (the owner then sees the changed version). Small edits: send \`changes\` (add_block, move_block, update_block, remove_block by block id; all or nothing). Big ones: send \`translations\`, each with all its blocks (a language you do not send stays as it is). Always send baseRevision (the updatedAt you read with get_page). Published pages are refused. Block fields: get_guide "pages". ${ANSWERS} ${READ_FIRST}`,
  input: McpUpdateDraftPageInputSchema,
  handler: async ({ id, baseRevision, translations, changes }, { deps, actor, adminUrl }) => {
    const page = changes
      ? await changePageBlocks(deps, actor, id, changes, baseRevision)
      : await updatePage(deps, actor, id, { translations }, baseRevision);
    const sent = changes ? { changes } : { translations };
    const all = [...updateWarnings(page, baseRevision), ...(await pageWarnings(deps, actor, page))];
    return writeAnswer(page, sent, ownerUrl(adminUrl, "page", page), all);
  },
});

export const PAGE_TOOLS: McpTool[] = [listPagesTool, getPageTool, createPageTool, updatePageTool];
