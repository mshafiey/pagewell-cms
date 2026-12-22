import {
  type ChangeSiteInput,
  parseSitePartKey,
  type Settings,
  type SiteChange,
  type SiteDraftPart,
  type SiteDraftStep,
  THROWN_AWAY_LABEL,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { can, requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { requireHumanPermission } from "../site-changed.js";
import {
  assertListRoom,
  assertRoom,
  assertSeen,
  assertSize,
  MAKES_CONTENT,
  partChanged,
  type Seen,
  toRows,
} from "./change-rules.js";
import { checkParts } from "./check.js";
import {
  type DraftRow,
  findDraftParts,
  findNextStep,
  listApplied,
  listDraftHeads,
  listSteps,
  liveTimes,
  moveStep,
  type NewStep,
  rowsFrom,
  writeStep,
} from "./draft.repo.js";
import { CHANGE_LABELS, copiedKeysOf, editPart, partKeyOf, partKeysOf, withIds } from "./edit-site.js";
import { type LoadedPart, loadParts, storedSettings } from "./parts.js";

// The site preview (ADR 0021): everything here changes only what the preview shows, never the live site.
// The owner and their AI share it; Apply and "go back" are in `apply.service.ts`.

/** Who works in the preview: the people who edit pages, and the AI for them. */
export const requireEditor = (actor: Actor) => requirePermission(actor, "pages:edit");

const previewChanged = () => new AppError("conflict", "The site preview changed, look at it again first");

export type SiteDraftView = {
  parts: SiteDraftPart[];
  /** Newest first; `undone` ones can be redone. */
  steps: SiteDraftStep[];
  /** The last times somebody applied, newest first: "go back" undoes it and everything after it. */
  applied: { id: string; createdBy: string; createdAt: string }[];
  canApply: boolean;
};

export async function getSiteDraft(deps: Deps, actor: Actor): Promise<SiteDraftView> {
  requireEditor(actor);
  const [heads, steps, applied] = await Promise.all([
    listDraftHeads(deps.db),
    listSteps(deps.db),
    listApplied(deps.db),
  ]);
  return { parts: heads.map(toDraftPart), steps, applied, canApply: mayApply(actor) };
}

type Head = Awaited<ReturnType<typeof listDraftHeads>>[number];

export function toDraftPart({ key, rev, liveAt, liveNow, removed, names }: Head): SiteDraftPart {
  const isNew = liveAt === "" && (key === "theme" || /^(page|menu|list):/.test(key));
  return {
    key,
    rev,
    state: removed ? "removed" : isNew ? "new" : "changed",
    liveChanged: liveAt !== liveNow,
    names: (JSON.parse(names ?? "[]") as SiteDraftPart["names"]).filter((n) => n.name),
  };
}

/** Owner and admin: the people who may publish pages and change the look. Never the AI. */
const mayApply = (actor: Actor) =>
  actor.type !== "ai" && can(actor, "pages:publish") && can(actor, "settings:manage");
export function requireApplyRight(actor: Actor) {
  requireHumanPermission(actor, "pages:publish");
  requireHumanPermission(actor, "settings:manage");
}

/** One part as the preview shows it. Its `rev` goes back as `seen` with a change. */
export async function getSitePart(deps: Deps, actor: Actor, key: string) {
  requireEditor(actor);
  const part = (await loadParts(deps, await storedSettings(deps), [key])).get(key);
  if (!part || (part.data === null && !part.inDraft)) {
    throw new AppError("not_found", "There is no such part of the website");
  }
  return { key, rev: part.rev, data: part.data, changed: part.inDraft };
}

/** What the caller gets back: the step, and the new `rev` of every part it changed. */
export type ChangeResult = { step: string; seen: Record<string, string> };

/** Makes the changes in order, all or nothing, as one step of "What changed". */
export const changeSite = async (deps: Deps, actor: Actor, input: ChangeSiteInput): Promise<ChangeResult> =>
  (await changeParts(deps, actor, input.changes, { revs: input.seen })).result;

/** A change as saved: its words in "What changed", and each part as the preview shows it now (null = removed). */
export type ChangedParts = {
  result: ChangeResult;
  label: string;
  subject: string | null;
  parts: { key: string; data: unknown }[];
  settings: Settings;
};

/**
 * `seen` null: on top of what the preview has now (a whole menu the AI proposes; Undo takes it back). The save
 * still refuses a part that somebody changed in between.
 */
export async function changeParts(
  deps: Deps,
  actor: Actor,
  sent: SiteChange[],
  seen: Seen | null,
): Promise<ChangedParts> {
  requireEditor(actor);
  const changes = withIds(sent, deps.ids);
  if (changes.some((c) => MAKES_CONTENT.has(c.op))) await assertMayAddContent(deps);
  const settings = await storedSettings(deps);
  const keys = partKeysOf(changes);
  const loaded = await loadParts(deps, settings, [...new Set([...keys, ...copiedKeysOf(changes)])]);
  const before = keys.map((key) => loaded.get(key) as LoadedPart);
  if (seen) assertSeen(before, seen);

  const parts = new Map(loaded);
  let subject: string | null = null;
  for (const [i, change] of changes.entries()) {
    const key = partKeyOf(change);
    const part = parts.get(key) as LoadedPart;
    const edited = editPart(parts, change, i, settings.defaultLocale);
    if (i === 0) subject = edited.subject;
    parts.set(key, { ...part, data: edited.data, rev: part.rev || "new" });
  }
  const edited = before.map((b) => ({ before: b, data: parts.get(b.key)?.data }));
  await assertListRoom(deps, changes, edited);
  const heads = await listDraftHeads(deps.db);
  assertRoom(heads, before);
  const added = heads.filter((h) => h.liveAt === "" && h.key.startsWith("page:")).map((h) => h.key);
  const checked = await checkParts(deps, actor, settings, edited, added);
  const rows = toRows(before, checked);
  assertSize(rows);
  const label = CHANGE_LABELS[changes[0]?.op ?? "set_section"];
  const result = await save(deps, actor, { label, subject, changes: changes.length }, before, rows);
  const after = keys.map((key, i) => ({ key, data: checked[i]?.data ?? null }));
  return { result, label, subject, parts: after, settings };
}

type StepText = Pick<NewStep, "label" | "subject" | "changes">;

export const newStep = (deps: Deps, actor: Actor, text: StepText, keys: string[]): NewStep => ({
  id: deps.ids.newId(),
  ...text,
  keys,
  viaAi: actor.type === "ai",
  createdBy: actor.userId,
  createdAt: deps.clock.now(),
});

async function save(
  deps: Deps,
  actor: Actor,
  text: StepText,
  before: Pick<LoadedPart, "key" | "rev" | "inDraft">[],
  rows: DraftRow[],
): Promise<ChangeResult> {
  const keys = before.map((b) => b.key);
  const step = newStep(deps, actor, text, keys);
  const revs = Object.fromEntries(before.map((b) => [b.key, b.inDraft ? b.rev : ""]));
  if (!(await writeStep(deps.db, step, rowsFrom(deps.db, rows, step.id), revs))) throw partChanged(keys);
  await audit(deps, actor, "change", { step: step.id, label: text.label, keys });
  return { step: step.id, seen: Object.fromEntries(rows.map((r) => [r.key, step.id])) };
}

export const audit = (deps: Deps, actor: Actor, verb: string, meta: Record<string, unknown>) =>
  recordAudit(deps, actor, { action: `site_draft.${verb}`, targetType: "site", meta });

/** `step` is the one the caller saw as the newest. People only: the AI has `undoOwnAiStep`. */
async function move(deps: Deps, actor: Actor, stepId: string, undone: boolean): Promise<void> {
  requireHumanPermission(actor, "pages:edit");
  const step = await findNextStep(deps.db, !undone);
  if (step?.id !== stepId) throw previewChanged();
  await takeStep(deps, actor, step, undone);
}

async function takeStep(deps: Deps, actor: Actor, step: { id: string; keys: string[] }, undone: boolean) {
  if (!(await moveStep(deps.db, step, undone, deps.ids.newId()))) throw previewChanged();
  await audit(deps, actor, undone ? "undo" : "redo", { step: step.id, keys: step.keys });
}

export const undoSiteChange = (deps: Deps, actor: Actor, step: string) => move(deps, actor, step, true);
export const redoSiteChange = (deps: Deps, actor: Actor, step: string) => move(deps, actor, step, false);

const NOT_YOURS =
  "You can only take back your own last change, while it is the newest one. Ask the owner to undo it in Edit my website";

/** The AI takes back its own last step: made by this person's AI and still the newest that counts. */
export async function undoOwnAiStep(deps: Deps, actor: Actor, stepId: string): Promise<void> {
  requireEditor(actor);
  const step = await findNextStep(deps.db, false);
  const own = step?.id === stepId && step.viaAi && step.createdBy === actor.userId && actor.type === "ai";
  if (!step || !own) throw new AppError("conflict", NOT_YOURS);
  await takeStep(deps, actor, step, true);
}

/**
 * "Throw away changes": all of them, or one part. The preview shows the live website again. People only; it is
 * a step too, so undo brings the changes back.
 */
export async function throwAwaySiteChanges(deps: Deps, actor: Actor, key?: string): Promise<void> {
  requireHumanPermission(actor, "pages:edit");
  const heads = (await listDraftHeads(deps.db)).filter((h) => key === undefined || h.key === key);
  if (heads.length === 0) throw new AppError("conflict", "There are no changes to throw away");
  const text = { label: THROWN_AWAY_LABEL, subject: null, changes: heads.length };
  await save(
    deps,
    actor,
    text,
    heads.map((h) => ({ ...h, inDraft: true })),
    [],
  );
}

/**
 * Somebody changed the live part after this change began. "Keep mine": the change stays and will replace the
 * newest live one. (The other answer is to throw away this part.)
 */
export async function keepMySiteChange(deps: Deps, actor: Actor, key: string): Promise<void> {
  requireApplyRight(actor);
  const [part] = parseSitePartKey(key) ? await findDraftParts(deps.db, [key]) : [];
  if (!part) throw new AppError("not_found", "This part has no change");
  const liveAt = (await liveTimes(deps.db, [key])).get(key) ?? "";
  const text = { label: "My change kept", subject: null, changes: 1 };
  await save(deps, actor, text, [{ ...part, inDraft: true }], [{ ...part, liveAt }]);
}
