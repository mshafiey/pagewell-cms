import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, requiredText, SlugSchema } from "./common.js";
import { MenuItemSchema } from "./menu.js";
import { CreatePageInputSchema } from "./page.js";
import { CreatePostInputSchema } from "./post.js";
import { CreateCategoryInputSchema, CreateTagInputSchema } from "./taxonomy.js";

/**
 * AI proposals: the AI asks for something it may not do itself (a new category, a new tag). Nothing
 * changes on the site; a person approves it in the approvals list and the change runs with that person's rights.
 */
export const PROPOSAL_KINDS = ["category", "tag", "menu", "post_change", "page_change"] as const;
export const ProposalKindSchema = z.enum(PROPOSAL_KINDS);
export type ProposalKind = z.infer<typeof ProposalKindSchema>;

/** `waiting` for a person; `sent_back` with the person's note; `approved`: done, `resultId` is the new thing. */
export const PROPOSAL_STATES = ["waiting", "sent_back", "approved"] as const;
export type ProposalState = (typeof PROPOSAL_STATES)[number];

const MenuItemsSchema = z.array(MenuItemSchema).max(30);
/**
 * The whole new item list of one menu. `before` is the list when the AI proposed it: a menu a person
 * changed since then makes the proposal old (it cannot be approved). `key` and `locale` are for the card.
 */
export const MenuProposalDataSchema = z.strictObject({
  menuId: IdSchema,
  key: SlugSchema,
  locale: LocaleSchema,
  items: MenuItemsSchema,
  before: MenuItemsSchema,
});
export type MenuProposalData = z.infer<typeof MenuProposalDataSchema>;

/**
 * A changed version of a live post or page. `targetId` is the post or page; `input`
 * is the whole new version (every language); `base` is the `updatedAt` the AI read: an item changed since
 * makes the proposal old. Lists leave `input` out (it can be long); the changes read and the approve use the
 * stored row.
 */
const changeData = <T extends z.ZodType>(input: T) =>
  z.strictObject({ targetId: IdSchema, base: DateTimeSchema, title: z.string(), input: input.optional() });
export const PostChangeDataSchema = changeData(CreatePostInputSchema);
export type PostChangeData = z.infer<typeof PostChangeDataSchema>;
export const PageChangeDataSchema = changeData(CreatePageInputSchema);
export type PageChangeData = z.infer<typeof PageChangeDataSchema>;
/** The two kinds that change a live item, and what each one changes. */
export const CHANGE_KINDS = { post_change: "post", page_change: "page" } as const;
export type ChangeKind = keyof typeof CHANGE_KINDS;
export const isChangeKind = (kind: ProposalKind): kind is ChangeKind => kind in CHANGE_KINDS;

/** What each kind carries: the input of the service that runs on approve. */
export const PROPOSAL_DATA = {
  category: CreateCategoryInputSchema,
  tag: CreateTagInputSchema,
  menu: MenuProposalDataSchema,
  post_change: PostChangeDataSchema,
  page_change: PageChangeDataSchema,
} as const;
export type ProposalData = z.infer<(typeof PROPOSAL_DATA)[ProposalKind]>;

export const ProposalSchema = z.object({
  id: IdSchema,
  kind: ProposalKindSchema,
  data: z.union([
    MenuProposalDataSchema,
    PostChangeDataSchema,
    PageChangeDataSchema,
    CreateCategoryInputSchema,
    CreateTagInputSchema,
  ]),
  /** Why the AI asks ("for the posts about our summer events"). */
  note: z.string(),
  state: z.enum(PROPOSAL_STATES),
  /** The person's note when it was sent back. */
  reply: z.string().nullable(),
  /** After approve: the id of the new category or tag. */
  resultId: IdSchema.nullable(),
  createdBy: IdSchema,
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
});
export type Proposal = z.infer<typeof ProposalSchema>;

/** How many proposals can wait at once (the approvals list shows them all). */
export const PROPOSALS_WAITING_MAX = 20;

const proposeFields = {
  note: requiredText(500).describe("One short sentence for the owner: why you suggest this."),
  proposalId: IdSchema.optional().describe(
    "Only to change a proposal the owner sent back (or one that still waits): its id. Left out: a new proposal.",
  ),
};
export const McpProposeCategoryInputSchema = CreateCategoryInputSchema.extend(proposeFields);
export const McpProposeTagInputSchema = CreateTagInputSchema.extend(proposeFields);

/** Approve: `updatedAt` of the proposal the person saw, so a proposal the AI changed meanwhile is not approved unseen. */
export const ProposalApproveSchema = z.strictObject({ updatedAt: DateTimeSchema });

/** The person's note when a proposal goes back to the AI. */
export const ProposalSendBackSchema = z.strictObject({ note: requiredText(1000) });
