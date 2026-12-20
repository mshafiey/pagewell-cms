import type { Guide } from "./guide.js";
import { TEXT_LIMITS } from "./limits.js";

/** What to check before and after writing any post or page. */
export const CONTENT_GUIDE: Guide = {
  id: "content",
  title: "Before you write",
  when: "Before you create a post or page, and when an answer has warnings.",
  text: `## Search before you create
- Look first: \`search_content\` (published), \`list_posts\` and \`list_pages\` (drafts too). If it exists, change
  that draft (\`update_draft_post\`, \`update_draft_page\`) instead of making a second one.
- Reuse photos: \`list_media\` (\`search\` finds one by a part of its name or alt text).
- A wrong alt text on a photo you uploaded and that is not live yet: \`update_media_alt\`. Any other photo: ask
  the owner (admin panel, Photos).

## Lengths people and Google see
- Title (\`title\`): ≤ ${TEXT_LIMITS.title} characters, the main words first.
- Summary of a post (\`summary\`): one or two sentences, ≤ ${TEXT_LIMITS.summary} characters. Every post needs one.
- Google title (\`seoTitle\`) ≤ ${TEXT_LIMITS.seoTitle}, Google description (\`seoDescription\`) ≤ ${TEXT_LIMITS.seoDescription}. Every page needs both.
- Every photo has a short alt text in each language that says what is in it. A photo in a text
  (\`![alt](media:<id>)\`) shows the alt you write there; leave it empty to use the photo's own alt text.
- Search engines also get the title, summary, cover photo, date and writer as structured data (schema.org);
  apps that are on may add more (for example a more exact type of article). It is built from the live post: write those well.

## Warnings in answers
Write answers can carry \`warnings\` (a post without a summary, a cover photo without alt text, a text over its length). Each one
names the language, the field, its length and the limit in characters. The draft is saved; fix them with one more update, or tell the owner why not.

## Changing a draft
An update keeps what you do not send: other languages, and in a language you send the summary, the Google title
and the Google description. Send "" to remove one. A post translation without a body keeps its old body.

## When it is ready
Send it with \`submit_for_review\` and a note. Several drafts at once: \`items\` (up to 20) with the one note.
Sent by mistake, or the owner wants one more change first: \`withdraw_submission\` makes it a draft again.
Only a person publishes.

## Before you finish
Every write answer has a \`reviewUrl\`. Call \`list_pending_reviews\` and show the owner what waits for them, each
with its link ("Check it here: …"). If something was sent back, read the reason (\`note\`), fix the draft and send
it again.
No \`list_pending_reviews\` in your tools? Your app holds an old tool list (see \`toolsNote\` in \`get_started\`). Until the
owner reconnects, use \`list_posts\` and \`list_pages\` with the \`status\` filter for "in review".
`,
};
