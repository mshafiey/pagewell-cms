import type { Item } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { ContentType } from "../../plugins/contract.js";
import { parseOrThrow } from "../../plugins/parse.js";

// The rules a content type adds to every save and publish of its items (ADR 0080).

type Data = Record<string, unknown>;

/**
 * The data a save stores, checked by the type's schema. Server-only fields never come from `data`: they stay as
 * `stored`, or as the type's `serverFieldsOnSave` answers, and `server` (from plugin code) is written over them.
 */
export async function draftToSave(
  type: ContentType,
  data: Data,
  stored: Data = {},
  server: Data = {},
): Promise<Data> {
  const names = type.serverFields ?? [];
  const only = (from: Data) =>
    Object.fromEntries(names.filter((n) => from[n] !== undefined).map((n) => [n, from[n]]));
  const sent = Object.fromEntries(Object.entries(data).filter(([key]) => !names.includes(key)));
  const checked = (fields: Data) =>
    parseOrThrow(type.fields, { ...sent, ...fields }, `Invalid ${type.label} item`) as Data;
  const kept = only(stored);
  const next = type.serverFieldsOnSave ? await type.serverFieldsOnSave(kept, checked(kept)) : kept;
  return checked(only({ ...next, ...server }));
}

/** Only plugin code acting for a person writes server-only fields, and only the ones the type names. */
export function assertServerFields(actor: Actor, type: ContentType, server: object): void {
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot write server-only fields");
  const other = Object.keys(server).find((key) => !type.serverFields?.includes(key));
  if (other) throw new Error(`${type.id}: ${other} is not in serverFields`);
}

/** Runs the type's `checkPublish` on a copy of the item: what goes live is what was checked, nothing else. */
export async function assertMayGoLive(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  item: Item,
): Promise<void> {
  const reasons = (await type.checkPublish?.({ deps, actor, item: structuredClone(item) })) ?? [];
  if (reasons.length > 0) throw new AppError("conflict", `This cannot go live yet: ${reasons.join("; ")}`);
}
