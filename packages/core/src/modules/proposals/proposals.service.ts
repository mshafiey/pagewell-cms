import {
  isChangeKind,
  PROPOSAL_DATA,
  PROPOSALS_WAITING_MAX,
  type Proposal,
  ProposalApproveSchema,
  type ProposalData,
  type ProposalKind,
  ProposalSendBackSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import type { CorePermission } from "../../permissions/roles.js";
import { recordAudit } from "../audit/audit.service.js";
import { withOpenNotes } from "../business/ai-notes.repo.js";
import { closeNotesFor, noteSentBack } from "../business/ai-notes.service.js";
import { mainFirst } from "../main-first.js";
import { requireHumanPermission } from "../site-changed.js";
import { type ListedProposal, withOld } from "./proposals.old.js";
import {
  countWaitingProposals,
  findProposal,
  insertProposal,
  listProposalRows,
  moveProposal,
} from "./proposals.repo.js";
import { checkLanguages, runProposal } from "./proposals.run.js";

/** The right a person needs to approve or send back each kind: the right to do the thing itself. */
export const RIGHT: Record<ProposalKind, CorePermission> = {
  category: "taxonomy:create",
  tag: "taxonomy:create",
  menu: "taxonomy:edit",
  post_change: "posts:publish",
  page_change: "pages:publish",
};
const audit = (deps: Deps, actor: Actor, verb: string, p: Pick<Proposal, "id" | "kind">) =>
  recordAudit(deps, actor, {
    action: `proposal.${verb}`,
    targetType: "proposal",
    targetId: p.id,
    meta: { kind: p.kind },
  });

async function getProposal(deps: Deps, id: string): Promise<Proposal> {
  const proposal = await findProposal(deps.db, id);
  if (!proposal) throw new AppError("not_found", "Proposal not found");
  return proposal;
}

async function assertRoom(deps: Deps): Promise<void> {
  if ((await countWaitingProposals(deps.db)) >= PROPOSALS_WAITING_MAX) {
    throw new AppError(
      "conflict",
      `${PROPOSALS_WAITING_MAX} proposals wait for the owner already. Ask the owner to look at them first.`,
    );
  }
}

export interface Ask {
  note: string;
  /** Change this proposal (sent back, or still waiting) instead of making a new one. */
  proposalId?: string;
}

/** The post or menu a proposal changes; nothing for a new category or tag. */
const targetOf = (data: ProposalData): string | undefined =>
  "targetId" in data ? data.targetId : "menuId" in data ? data.menuId : undefined;

/** Stores a checked proposal: a new row, or the changed version of one that was sent back or still waits. */
export async function saveProposal(
  deps: Deps,
  actor: Actor,
  kind: ProposalKind,
  data: ProposalData,
  ask: Ask,
): Promise<Proposal> {
  const now = deps.clock.now();
  if (ask.proposalId) {
    const old = await getProposal(deps, ask.proposalId);
    if (old.kind !== kind) throw new AppError("validation", `This proposal is a ${old.kind}, not a ${kind}`);
    // Only the one who made it changes it, and it stays about the same post or menu.
    if (old.createdBy !== actor.userId || targetOf(old.data) !== targetOf(data)) {
      throw new AppError(
        "forbidden",
        "This proposal is not yours to change, or it is about something else. Make a new one.",
      );
    }
    if (old.state === "sent_back") await assertRoom(deps);
    const next = { data, note: ask.note, state: "waiting" as const, reply: null, updatedAt: now };
    if (!(await moveProposal(deps.db, old.id, ["waiting", "sent_back"], next))) {
      throw new AppError("conflict", "This proposal was approved already. Make a new one.");
    }
    await closeNotesFor(deps, actor, "proposal", [old.id]);
    await audit(deps, actor, "update", old);
    return { ...old, ...next };
  }
  await assertRoom(deps);
  const proposal: Proposal = {
    id: deps.ids.newId(),
    kind,
    data,
    note: ask.note,
    state: "waiting",
    reply: null,
    resultId: null,
    createdBy: actor.userId,
    createdAt: now,
    updatedAt: now,
  };
  await insertProposal(deps.db, proposal);
  await audit(deps, actor, "create", proposal);
  return proposal;
}

/**
 * The AI (or a person through it) suggests a new category or tag. Nothing is created: the row waits for a
 * person. Needs the right to write drafts; who may approve is checked on approve.
 */
export async function propose(
  deps: Deps,
  actor: Actor,
  input: Ask & { kind: "category" | "tag"; data: unknown },
): Promise<Proposal> {
  requirePermission(actor, "posts:create");
  const data = PROPOSAL_DATA[input.kind].parse(input.data);
  const translations = mainFirst(data.translations, await checkLanguages(deps, data));
  return saveProposal(deps, actor, input.kind, { ...data, translations }, input);
}

/** For the approvals list: the waiting proposals this person may approve (none for the AI). */
export async function listWaitingProposals(deps: Deps, actor: Actor): Promise<ListedProposal[]> {
  if (actor.type === "ai") return [];
  const rows = await listProposalRows(deps.db, ["waiting"], PROPOSALS_WAITING_MAX);
  const mine = await withOld(
    deps,
    actor,
    rows.filter((p) => can(actor, RIGHT[p.kind])),
  );
  // A list never carries the whole new version of a post: the changes read shows it.
  return mine.map((p) => (isChangeKind(p.kind) ? { ...p, data: { ...p.data, input: undefined } } : p));
}

/**
 * For the AI's `list_pending_reviews`: what waits and what came back. A sent-back proposal whose
 * note the AI marked done (it will not send it again) is left out.
 */
export async function listOpenProposals(deps: Deps, actor: Actor): Promise<ListedProposal[]> {
  requirePermission(actor, "taxonomy:read");
  const rows = await listProposalRows(deps.db, ["waiting", "sent_back"], PROPOSALS_WAITING_MAX);
  const back = rows.filter((p) => p.state === "sent_back").map((p) => p.id);
  const open = await withOpenNotes(deps.db, "proposal", back);
  return withOld(
    deps,
    actor,
    rows.filter((p) => p.state === "waiting" || open.has(p.id)),
  );
}

/**
 * A person says yes: the thing is done with that person's rights. The proposal is claimed first, so it runs
 * once; if the run fails it waits again.
 */
export async function approveProposal(
  deps: Deps,
  actor: Actor,
  id: string,
  input: unknown,
): Promise<Proposal> {
  const seen = ProposalApproveSchema.parse(input).updatedAt;
  const proposal = await getProposal(deps, id);
  requireHumanPermission(actor, RIGHT[proposal.kind]);
  const now = deps.clock.now();
  // Only the version this person saw: the AI may have changed the proposal since the list was loaded.
  const claimed =
    proposal.updatedAt === seen &&
    (await moveProposal(deps.db, id, ["waiting"], { state: "approved", updatedAt: now }, seen));
  if (!claimed)
    throw new AppError("conflict", "This proposal changed or does not wait any more. Look again.");
  let resultId: string;
  try {
    resultId = await runProposal(deps, actor, proposal);
  } catch (err) {
    await moveProposal(deps.db, id, ["approved"], { state: "waiting", updatedAt: proposal.updatedAt });
    throw err;
  }
  // No notes to close: a waiting proposal has none (they close when the AI sends it again).
  await moveProposal(deps.db, id, ["approved"], { resultId });
  await audit(deps, actor, "approve", proposal);
  return { ...proposal, state: "approved", resultId, updatedAt: now };
}

/** A person says "not like this": the proposal goes back with a note the AI finds in its notes. */
export async function sendBackProposal(
  deps: Deps,
  actor: Actor,
  id: string,
  input: unknown,
): Promise<Proposal> {
  const { note } = ProposalSendBackSchema.parse(input);
  const proposal = await getProposal(deps, id);
  requireHumanPermission(actor, RIGHT[proposal.kind]);
  const next = { state: "sent_back" as const, reply: note, updatedAt: deps.clock.now() };
  if (!(await moveProposal(deps.db, id, ["waiting"], next))) {
    throw new AppError("conflict", "This proposal does not wait any more");
  }
  await noteSentBack(deps, actor, { type: "proposal", id }, note);
  await audit(deps, actor, "send_back", proposal);
  return { ...proposal, ...next };
}

/** The words for a list: the new name, or the menu's place and language ("main menu (fa)"). */
export function proposalTitle(p: Proposal): string {
  if ("translations" in p.data) return p.data.translations[0]?.name ?? "";
  return "title" in p.data ? p.data.title : `${p.data.key} menu (${p.data.locale})`;
}
