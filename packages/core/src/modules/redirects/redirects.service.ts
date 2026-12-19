import type { CreateRedirectInput, PaginationQuery, Redirect, UpdateRedirectInput } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { requirePermission } from "../../permissions/permissions.js";
import { recordAudit } from "../audit/audit.service.js";
import { assertMayAddContent } from "../content-guard.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import {
  deleteRedirectRow,
  findRedirect,
  insertRedirect,
  listRedirectRows,
  loadRedirectMap,
  MAX_REDIRECTS,
  updateRedirectRow,
} from "./redirects.repo.js";
import { createsLoop } from "./redirects.rules.js";

export type RedirectPage = { items: Redirect[]; nextCursor: string | null };

const loopError = () => new AppError("conflict", "This redirect would create a loop");

async function done(deps: Deps, actor: Actor, verb: string, id: string, meta?: Record<string, unknown>) {
  await recordAudit(deps, actor, { action: `redirect.${verb}`, targetType: "redirect", targetId: id, meta });
  await emitSiteChanged(deps, "redirect", actor);
}

export async function listRedirects(deps: Deps, actor: Actor, query: PaginationQuery): Promise<RedirectPage> {
  requirePermission(actor, "taxonomy:read");
  const rows = await listRedirectRows(deps.db, query.limit + 1, query.cursor);
  const items = rows.slice(0, query.limit);
  return { items, nextCursor: rows.length > query.limit ? (items.at(-1)?.id ?? null) : null };
}

export async function createRedirect(
  deps: Deps,
  actor: Actor,
  input: CreateRedirectInput,
): Promise<Redirect> {
  requireHumanPermission(actor, "taxonomy:create");
  await assertMayAddContent(deps);
  const existing = await loadRedirectMap(deps.db);
  if (existing.size >= MAX_REDIRECTS) throw new AppError("conflict", "Too many redirects, delete some first");
  if (createsLoop(existing, input.from, input.to)) throw loopError();
  const redirect: Redirect = { id: deps.ids.newId(), ...input, createdAt: deps.clock.now() };
  if (!(await insertRedirect(deps.db, redirect))) {
    throw new AppError("conflict", "This path already has a redirect");
  }
  await done(deps, actor, "create", redirect.id, { from: redirect.from, to: redirect.to });
  return redirect;
}

export async function updateRedirect(
  deps: Deps,
  actor: Actor,
  id: string,
  input: UpdateRedirectInput,
): Promise<Redirect> {
  requireHumanPermission(actor, "taxonomy:edit");
  const before = await findRedirect(deps.db, id);
  if (!before) throw new AppError("not_found", "Redirect not found");
  const next = { ...before, to: input.to ?? before.to, status: input.status ?? before.status };
  if (next.from === next.to)
    throw new AppError("validation", "Redirect points to itself", { to: ["Redirect points to itself"] });
  if (createsLoop(await loadRedirectMap(deps.db), next.from, next.to)) throw loopError();
  await updateRedirectRow(deps.db, id, next.to, next.status);
  await done(deps, actor, "update", id, { from: next.from, to: next.to });
  return next;
}

export async function deleteRedirect(deps: Deps, actor: Actor, id: string): Promise<void> {
  requireHumanPermission(actor, "taxonomy:delete");
  if (!(await findRedirect(deps.db, id))) throw new AppError("not_found", "Redirect not found");
  await deleteRedirectRow(deps.db, id);
  await done(deps, actor, "delete", id);
}
