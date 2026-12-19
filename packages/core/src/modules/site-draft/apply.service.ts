import { BrandSchema, type Settings } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { auditRow } from "../audit/audit.service.js";
import { guardWrite } from "../pages/pages.save.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { cacheSettings } from "../settings/settings.service.js";
import { applyDraft } from "./apply.repo.js";
import { partChanged } from "./change-rules.js";
import { checkTexts, checkThemePart } from "./check.js";
import {
  appliedKeysSince,
  findDraftParts,
  listApplied,
  listDraftHeads,
  partsBeforeApply,
  writeStep,
} from "./draft.repo.js";
import { loadLive, storedSettings } from "./parts.js";
import { audit, newStep, requireApplyRight } from "./site-draft.service.js";

const SMALL = ["look", "texts"];

/** The small parts go through the server: they are settings rows, which are also cached. */
async function smallParts(deps: Deps, settings: Settings, keys: string[]) {
  const changed = keys.filter((k) => SMALL.includes(k));
  if (changed.length === 0) return { live: {}, settings: [] };
  const [rows, live] = await Promise.all([
    findDraftParts(deps.db, changed),
    loadLive(deps, settings, changed),
  ]);
  const now = Object.fromEntries(changed.map((k) => [k, live.get(k)?.data]));
  const next: Record<string, unknown> = { ...now };
  for (const row of rows) next[row.key] = JSON.parse(row.data ?? "null");
  const brand: [string, unknown][] = keys.includes("look") ? [["brand", BrandSchema.parse(next.look)]] : [];
  const texts = keys.includes("texts") ? Object.entries(checkTexts(settings, next.texts)) : [];
  return { live: now, settings: [...brand, ...texts] };
}

/** Checked again with today's rules: a theme saved before a check was added does not go live . */
async function recheckTheme(deps: Deps) {
  const [row] = await findDraftParts(deps.db, ["theme"]);
  if (row?.data) checkThemePart(JSON.parse(row.data));
}

/** Names the reason when Apply cannot run. `step`: the newest step the person saw. */
function assertReady(heads: Awaited<ReturnType<typeof listDraftHeads>>) {
  if (heads.length === 0) throw new AppError("conflict", "There are no changes to apply");
  const stale = heads.filter((h) => h.liveAt !== h.liveNow).map((h) => h.key);
  if (stale.length > 0) throw partChanged(stale);
}

/**
 * "Apply now" (ADR 0021): everything in the site preview goes live at once, or nothing does. People who may
 * publish pages and change the look only, never the AI (ADR 0007).
 */
export async function applySiteDraft(deps: Deps, actor: Actor, step: string): Promise<{ applied: string }> {
  requireApplyRight(actor);
  const heads = await listDraftHeads(deps.db);
  assertReady(heads);
  const keys = heads.map((h) => h.key);
  const small = await smallParts(deps, await storedSettings(deps), keys);
  if (keys.includes("theme")) await recheckTheme(deps);
  const id = deps.ids.newId();
  const has = (kind: string) => keys.some((k) => k.startsWith(kind));
  const row = auditRow(deps, actor, {
    action: "site_draft.apply",
    targetType: "site",
    meta: { applied: id, keys, removed: heads.filter((h) => h.removed).map((h) => h.key) },
  });
  const input = { id, step, by: actor.userId, at: deps.clock.now(), ...small, audit: row };
  await guardWrite(async () => {
    if (
      await applyDraft(deps.db, input, {
        pages: has("page:"),
        menus: has("menu:"),
        lists: has("list:"),
        theme: has("theme"),
      })
    )
      return;
    throw new AppError(
      "conflict",
      "Nothing was applied: the website or the site preview changed, a post uses the address of a page, or the front page was removed. Look at the changes again.",
    );
  });
  if (small.settings.length > 0) await cacheSettings(deps, await loadStoredSettings(deps));
  return { applied: id };
}

/**
 * "Go back": the website as it was before that Apply, put into the site preview as one step. The person looks at
 * it and applies it like any other change, so nothing goes live unseen and it can be undone.
 */
export async function goBackToBefore(deps: Deps, actor: Actor, applied: string): Promise<{ step: string }> {
  requireApplyRight(actor);
  const version = (await listApplied(deps.db)).find((a) => a.id === applied);
  if (!version) throw new AppError("not_found", "This version is not kept any more");
  const keys = await appliedKeysSince(deps.db, applied);
  const text = { label: "Back to the website before", subject: version.createdAt, changes: keys.length };
  const step = newStep(deps, actor, text, keys);
  const drafts = await listDraftHeads(deps.db);
  const revs = Object.fromEntries(keys.map((k) => [k, drafts.find((d) => d.key === k)?.rev ?? ""]));
  if (!(await writeStep(deps.db, step, partsBeforeApply(deps.db, applied, step.id), revs))) {
    throw partChanged(keys);
  }
  await audit(deps, actor, "go_back", { step: step.id, applied, keys });
  return { step: step.id };
}
