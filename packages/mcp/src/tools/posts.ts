import {
  authorNames,
  createPost,
  describedPluginFieldsOf,
  getPost,
  listPosts,
  searchContent,
  updatePost,
} from "@pagewell/core";
import {
  McpCreatePostInputSchema,
  McpGetPostInputSchema,
  McpSearchInputSchema,
  McpUpdateDraftPostInputSchema,
  PostListQuerySchema,
} from "@pagewell/schemas";
import {
  editorUrl,
  NOTHING_SENT_WARNING,
  ownerUrl,
  postListItem,
  publicUrls,
  updateWarnings,
  writeAnswer,
} from "../internal/answers.js";
import { postWarnings } from "../internal/content-warnings.js";
import { postAsMarkdown, withBodies } from "../internal/markdown.js";
import { withOldBodies } from "../internal/old-bodies.js";
import { assertProfileAsked } from "../internal/profile-first.js";
import { type McpTool, tool } from "../tool.js";
import { ANSWERS, POST_FIELDS, READ_FIRST, UPLOAD_ORDER } from "./texts.js";

// Read tools are strict: an argument the tool does not know is refused by name instead of ignored.
// The services decide what an AI actor may do (drafts only); a tool only maps input and answers.

/** The search marks the found words in the title (HTML); the AI gets the title as written. */
const plainTitle = (html: string) =>
  html.replace(/<\/?mark>/g, "").replace(/&#(\d+);/g, (_, code: string) => String.fromCharCode(Number(code)));

const searchTool = tool({
  name: "search_content",
  readOnly: true,
  description:
    "Search published posts and pages by text. Returns id, type, status, title, slug, `isHome` for the home page (its address is the language's root) and a snippet (the found words are inside <mark> tags). Drafts: list_posts.",
  input: McpSearchInputSchema.strict(),
  // Search reads published rows only, so the status is always "published".
  handler: async ({ q, locale }, { deps }) =>
    (await searchContent(deps, { q, locale, limit: 10 })).items.map((hit) => ({
      ...hit,
      title: plainTitle(hit.title),
      status: "published",
    })),
});

const listPostsTool = tool({
  name: "list_posts",
  readOnly: true,
  description:
    "List posts (drafts included), newest edit first: id, status, dates, `featured`, title, slug, summary (no body; read one with get_post), authorName (the name of the writer, as the site shows it), and `urls` (the public address per language) when published. `q` matches title and summary. Pass `cursor` from `nextCursor` for more.",
  input: PostListQuerySchema.strict(),
  handler: async (query, { deps, actor, siteOrigin }) => {
    const page = await listPosts(deps, actor, query);
    const names = await authorNames(
      deps,
      page.items.map((p) => p.authorId),
    );
    const items = page.items.map((p) => ({
      ...postListItem(p),
      authorName: names.get(p.authorId) ?? null,
      ...publicUrls(siteOrigin, p),
    }));
    return { items, nextCursor: page.nextCursor };
  },
});

const getPostTool = tool({
  name: "get_post",
  readOnly: true,
  description:
    'Read one post with all its translations and `authorName` (the name of the writer, as the site shows it). as: "markdown" gives each body as bodyMarkdown (easier to edit). A published one also has `urls`: its public address per language. `pluginFields`: extra fields the site\'s apps add to posts (label, what they are for, data), shown on the live post page; with `perLocale: true` the data is one value per language (`{ <locale>: value }`), and a language without one shows nothing. Read only: a person changes them in the admin panel.',
  input: McpGetPostInputSchema.strict(),
  handler: async ({ id, as }, { deps, actor, siteOrigin }) => {
    const post = await getPost(deps, actor, id);
    const authorName = (await authorNames(deps, [post.authorId])).get(post.authorId) ?? null;
    const pluginFields = await describedPluginFieldsOf(deps, post.id);
    return {
      ...(as === "markdown" ? postAsMarkdown(post) : post),
      authorName,
      ...(Object.keys(pluginFields).length > 0 && { pluginFields }),
      ...publicUrls(siteOrigin, post),
    };
  },
});

const createPostTool = tool({
  name: "create_draft_post",
  description: `Create a new post as a draft. A person reviews and publishes it in the admin panel. Each translation has body (rich text JSON) or bodyMarkdown. ${POST_FIELDS} ${UPLOAD_ORDER} ${ANSWERS} ${READ_FIRST}`,
  input: McpCreatePostInputSchema,
  handler: async ({ skipProfile, ...raw }, { deps, actor, adminUrl }) => {
    await assertProfileAsked(deps, actor, skipProfile);
    const { input, warnings } = withBodies(raw);
    const post = await createPost(deps, actor, input);
    const all = [...warnings, ...(await postWarnings(deps, actor, post))];
    return writeAnswer(post, raw, editorUrl(adminUrl, "post", post.id), all);
  },
});

const updatePostTool = tool({
  name: "update_draft_post",
  description: `Change a post that is a draft or waits for review (the owner then sees the changed version). Published posts are refused. A translation may have body or bodyMarkdown (read it with get_post as "markdown"); without one the old body stays. A language you do not send stays as it is; in a language you send, title, slug, summary, seoTitle and seoDescription you leave out stay too (send "" to remove a summary, seoTitle or seoDescription). A new language needs title and slug. ${POST_FIELDS} Send baseRevision (the updatedAt you read) so a person's edit is never overwritten. ${ANSWERS} ${READ_FIRST}`,
  input: McpUpdateDraftPostInputSchema,
  handler: async ({ id, baseRevision, ...raw }, { deps, actor, adminUrl }) => {
    const filled = await withOldBodies(deps, actor, id, raw);
    const { input, warnings } = withBodies(filled.raw);
    // A kept body belongs to the revision it was read from: a person's edit in between is a conflict.
    const post = await updatePost(deps, actor, id, input, baseRevision ?? filled.readAt);
    const all = [
      ...(Object.keys(raw).length ? [] : [NOTHING_SENT_WARNING]),
      ...updateWarnings(post, baseRevision),
      ...warnings,
      ...(await postWarnings(deps, actor, post)),
    ];
    return writeAnswer(post, raw, ownerUrl(adminUrl, "post", post), all);
  },
});

export const POST_TOOLS: McpTool[] = [searchTool, listPostsTool, getPostTool, createPostTool, updatePostTool];
