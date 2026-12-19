import { PROPOSAL_KINDS, PROPOSAL_STATES, type ProposalData } from "@pagewell/schemas";
import { index, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

/**
 * AI proposals: what the AI asks a person to do for it (a new category, a new tag, …).
 * `data` is checked by `PROPOSAL_DATA[kind]`. A row changes nothing on the site until a person approves it.
 */
export const proposals = sqliteTable(
  "proposals",
  {
    id: id(),
    kind: text("kind", { enum: PROPOSAL_KINDS }).notNull(),
    data: json<ProposalData>("data").notNull(),
    note: text("note").notNull(),
    state: text("state", { enum: PROPOSAL_STATES }).notNull().default("waiting"),
    reply: text("reply"),
    resultId: text("result_id"),
    createdBy: text("created_by").notNull(),
    createdAt: createdAt(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("proposals_state_updated").on(t.state, t.updatedAt)],
);
