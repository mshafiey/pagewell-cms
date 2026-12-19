import { propose, proposePostChange } from "@pagewell/core";
import {
  McpProposeCategoryInputSchema,
  McpProposeChangeInputSchema,
  McpProposeTagInputSchema,
  type Proposal,
} from "@pagewell/schemas";
import { inboxUrl } from "../internal/answers.js";
import { withBodies } from "../internal/markdown.js";
import { withOldBodies } from "../internal/old-bodies.js";
import { type McpCall, type McpTool, tool } from "../tool.js";

// The AI suggests what it may not do itself. A person approves it; nothing changes before.

const TELL_THE_OWNER =
  "Nothing is changed yet. Give the owner the inboxUrl: they approve it there or send it back with a note.";
const AFTER =
  "Nothing is created until the owner approves it in the admin panel; then it is in list_categories / suggest_tags and a draft can use its id. Sent back: the owner's note is in list_ai_notes; send the changed proposal again with `proposalId`.";
const CHANGE_AFTER =
  "The change waits until the owner approves it in the admin panel. Sent back: the owner's note is in list_ai_notes; send the changed post again with `proposalId`. If a person changes the post first, the proposal is old (list_pending_reviews says `old`): read it again and propose again with `proposalId`.";

function sent(call: McpCall, proposal: Proposal, warnings: string[] = []) {
  return {
    ...(warnings.length > 0 && { warnings }),
    proposalId: proposal.id,
    kind: proposal.kind,
    state: proposal.state,
    inboxUrl: inboxUrl(call.adminUrl),
    tellTheOwner: TELL_THE_OWNER,
  };
}

export const PROPOSAL_TOOLS: McpTool[] = [
  tool({
    name: "propose_category",
    description: `Suggest a new category to the owner, with its name and slug in every language of the site (get_site_info lists them) and a short note why. First check list_categories: do not suggest one that exists. ${AFTER}`,
    input: McpProposeCategoryInputSchema,
    handler: async ({ note, proposalId, ...data }, call) =>
      sent(call, await propose(call.deps, call.actor, { kind: "category", data, note, proposalId })),
  }),
  tool({
    name: "propose_tag",
    description: `Suggest a new tag to the owner, with its name and slug in every language of the site and a short note why. First check suggest_tags: do not suggest one that exists. ${AFTER}`,
    input: McpProposeTagInputSchema,
    handler: async ({ note, proposalId, ...data }, call) =>
      sent(call, await propose(call.deps, call.actor, { kind: "tag", data, note, proposalId })),
  }),
  tool({
    name: "propose_change",
    description: `Suggest a change to a post that is LIVE (published or scheduled): you cannot change it yourself. Send type "post", the id, a short note for the owner, and the change as in update_draft_post (only what changes; a language, title, slug or short text you leave out stays; a new language needs title and slug; body or bodyMarkdown). A draft is changed with update_draft_post instead; a page with change_website. ${CHANGE_AFTER}`,
    input: McpProposeChangeInputSchema,
    handler: async ({ note, proposalId, post: input }, call) => {
      const { id, baseRevision, ...raw } = input;
      const filled = await withOldBodies(call.deps, call.actor, id, raw);
      const { input: change, warnings } = withBodies(filled.raw);
      const post = { note, proposalId, id, change, baseRevision: baseRevision ?? filled.readAt };
      return sent(call, await proposePostChange(call.deps, call.actor, post), warnings);
    },
  }),
];
