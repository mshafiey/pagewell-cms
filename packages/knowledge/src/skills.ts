import type { Guide } from "./guide.js";
import { EMBED_SERVICE_NAMES, TEXT_LIMITS } from "./limits.js";

/** How to write a post in the owner's voice. */
export const WRITE_POST: Guide = {
  id: "write-post",
  title: "Write a post",
  when: "Before you write or rewrite a post or a page (the same rules apply to pages).",
  text: `## Before you write
1. Call \`get_site_info\` with part "profile": what the business is, its tone, "say", "never say", an example and
   what to ask first, per language.
   Also read the pack for this kind of site (\`get_guide\`, id "pack-…", see get_started).
2. If the topic touches anything in "ask first" (prices, dates, health, promises), ask the owner before you write.
3. Ask one short question if the topic is unclear. Do not ask more than you need.
4. Search before you create, and keep the lengths in \`get_guide\` id "content".

## Write
- Use the owner's tone words. Sound like the example, not like an advert.
- Never use a word or phrase from "never say", in any form or language. Check the draft once more for them at the end.
- Short title (≤ ${TEXT_LIMITS.title} characters), a first sentence that says what it is about, short paragraphs, plain words.
- Write in each language the owner asks for; do not translate silently. Keep facts the same in every language.
- Never invent prices, dates, names, quotes or awards. If you do not know, leave it out or ask.
- A photo: only one the owner gave you, with a short alt text. Small: \`upload_media_to_draft\`; a real photo is too big for the chat: \`get_upload_link\` (the owner drops it, then call it again with the \`uploadId\`), or \`upload_media_from_url\` for an https address the owner gave.

## Body format
Write the body as Markdown in \`bodyMarkdown\` (simplest), or as rich text JSON in \`body\`, one of the two:
- Markdown: \`## Heading\`, \`**bold**\`, \`*italic*\`, \`[link](/en/about)\` (only /paths or https://), lists with
  \`-\` or \`1.\`, \`> quote\`, \`---\`, and a photo on its own line: \`![A cup of coffee](media:<id>)\` with the id
  from \`upload_media_to_draft\`. Tables and HTML are kept as plain text; the answer lists such warnings.
- A video or audio from another site: its link alone in a paragraph (\`https://youtu.be/…\`). Only
  ${EMBED_SERVICE_NAMES}; it plays on the page after the visitor's click. Any other link stays a link. Never \`<iframe>\`.
- JSON: \`{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hello"}]}]}\`.
- To change a draft, read it with \`get_post\` and \`as: "markdown"\`, edit, and send it back with
  \`baseRevision\` = its \`updatedAt\`. "The post changed" means a person edited it: read it again first.

## Save
- The order: 1. upload the photos (\`upload_media_to_draft\`), 2. create the post with their ids
  (\`create_draft_post\`), 3. \`submit_for_review\` when the owner says it is ready.
- New post: \`create_draft_post\`. A change to a draft: \`update_draft_post\`. Both take, beside \`translations\`:
  \`categoryId\` (\`list_categories\`), \`tagIds\` (only existing tags: \`suggest_tags\`), \`coverMediaId\` (the cover photo)
  and \`featured\` (true = an important post, for a slider with \`featuredOnly\`; only when the owner wants it).
- A published post or page has \`urls\` in \`get_post\` / \`get_page\`: its public address per language.
- When the owner says it is ready, send it with \`submit_for_review\` and a note (what to do: publish it, make it
  the home page). Tell the owner in one or two lines what you wrote and that it waits for them in the admin panel.
- If \`get_post\` shows a \`reviewNote\` the owner wrote when sending it back, fix that first.
- \`get_post\` may show \`pluginFields\` (a corrections note, …): you cannot change them; tell the owner what to write
  in the admin panel. With \`perLocale: true\` they are one value per language: suggest one for each translation.
`,
};

/** A plain-words check of how findable a post or page is. Read only, suggestions as drafts. */
export const SEO_REVIEW: Guide = {
  id: "seo-review",
  title: "Help people find it",
  when: "The owner asks how to be found, or asks you to check a post or page.",
  text: `Check one post or page (\`get_post\`, \`get_page\`) or a few recent ones (\`list_posts\`). Say what to improve
in plain words, at most five points, most useful first. Never say "SEO", "meta" or "keywords" to the owner; say
"how people find you" and "the words people search for".

## Check
- Title: says what it is about, ≤ ${TEXT_LIMITS.title} characters, the main words first.
- Summary (excerpt): one or two sentences, ≤ ${TEXT_LIMITS.summary} characters, the words people would search for.
- First paragraph answers the question the title raises.
- Address (slug): short, words joined with "-", no dates unless the date is the point.
- Not the first address word of an app's pages (for example the word its list lives at): the site refuses it.
- Photos have a short alt text that says what is in them.
- Each language has its own title and summary, not a copy.
- Links to one or two related posts or pages (\`search_content\` finds published ones).

## The whole site
\`check_seo\` checks the live site: the "get found" score, whether AI answer tools may read it, whether a Google
or Bing ownership code is set, and the posts, pages and photos that lack a search description, a summary or an
alt text. Each gap says what you may do. \`get_site_info\` part "seo" gives the same state without the lists.
- You never change AI access or ownership codes: the owner does, in the admin panel under
  Settings, Connections.
- \`tellsSearchEngines\`: the site sends Bing and others the address of each new, changed or removed page, so they look
  sooner (Google does not take part). Off until the owner turns it on in the admin panel under Get found.
- What engines really read: the page itself, its title and description, dates, photos' alt texts and the
  sitemap. An app may keep a page out of search engines until it is ready (visitors still see it); the app's own
  guide or tool says what is missing. \`llms.txt\` (the pages and newest posts) is only a proposal; most engines ignore it. Do not promise rankings.

## Then
Offer to make the changes as a draft: a draft post with \`update_draft_post\`, a draft page with
\`update_draft_page\`. A published post is not changed by you: send the change with \`propose_change\`; a live page
with \`change_website\`. The owner approves it. Keep the owner's voice (\`get_site_info\` part "profile").
`,
};
