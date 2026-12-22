import type { Item } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import type { ContentType } from "../../plugins/contract.js";
import { parseOrThrow } from "../../plugins/parse.js";

// The rules a content type adds to every save and publish of its items (ADR 0080).

type Data = Record<string, unknown>;

const isObject = (v: unknown): v is Data => typeof v === "object" && v !== null;

/** Equal as stored JSON: the order of keys does not count, nor a key that is `undefined`. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (!isObject(a) || !isObject(b)) return a === b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((key) => sameJson(a[key], b[key]));
}

const only = (data: Data, keep: (name: string) => boolean): Data =>
  Object.fromEntries(Object.entries(data).filter(([key, value]) => value !== undefined && keep(key)));

/** The answer of plugin code that must be a list of texts: anything else is an error, never a yes. */
function textList(type: ContentType, what: string, answer: unknown): string[] {
  if (Array.isArray(answer) && answer.every((entry) => typeof entry === "string")) return answer;
  throw new Error(`${type.id}: ${what} must answer a list of texts`);
}

/** The stored server-only fields a save keeps: all, or the ones the type's `serverFieldsOnSave` names. */
async function keptFields(type: ContentType, stored: Data, sent: Data, invalid: string): Promise<Data> {
  if (type.serverFieldsOnSave === undefined) return stored;
  const isServer = (name: string) => type.serverFields?.includes(name) ?? false;
  const draft = only(parseOrThrow(type.fields, sent, invalid) as Data, (name) => !isServer(name));
  // Copies: the answer names what stays, it cannot change a value.
  const answer = await type.serverFieldsOnSave(structuredClone(stored), structuredClone(draft));
  const names = textList(type, "serverFieldsOnSave", answer);
  const other = names.find((name) => !isServer(name));
  if (other !== undefined) throw new Error(`${type.id}: ${other} is not in serverFields`);
  return only(stored, (name) => names.includes(name));
}

/**
 * The data a save stores, checked by the type's schema. Server-only fields never come from `data`: they stay as
 * `stored`, and `server` (from plugin code) is written over them. A stored one that the schema refuses or
 * changes now is dropped, so the item can still be saved; one in `server` is an error then. `invalid`: the message when the
 * schema refuses `data`.
 */
export async function draftToSave(
  type: ContentType,
  data: Data,
  stored: Data = {},
  server: Data = {},
  invalid = `Invalid ${type.label} item`,
): Promise<Data> {
  const names: readonly string[] = type.serverFields ?? [];
  const sent = only(data, (name) => !names.includes(name));
  const own = only(server, () => true);
  const before = only(stored, (name) => names.includes(name) && !Object.hasOwn(server, name));
  let kept = await keptFields(type, before, sent, invalid);
  for (;;) {
    const parsed = type.fields.safeParse({ ...sent, ...kept, ...own });
    const meant: Data = { ...kept, ...own };
    const wrong = parsed.success
      ? Object.keys(meant).filter((name) => !sameJson((parsed.data as Data)[name], meant[name]))
      : (parsed.error?.issues ?? []).map((issue) => String(issue.path[0]));
    // A server-only field nobody wrote stays missing, also when the schema fills it in from other data.
    if (parsed.success && wrong.length === 0)
      return only(parsed.data as Data, (name) => !names.includes(name) || Object.hasOwn(meant, name));
    const size = Object.keys(kept).length;
    if (size === 0) {
      parseOrThrow(type.fields, { ...sent, ...own }, invalid);
      throw new Error(`${type.id}: the schema changes the server-only field ${wrong[0]}`);
    }
    const left = only(kept, (name) => !wrong.includes(name));
    kept = Object.keys(left).length < size ? left : {};
  }
}

/** Only plugin code acting for a person writes server-only fields, and only the ones the type names. */
export function assertServerFields(actor: Actor, type: ContentType, server: object): void {
  if (actor.type === "ai") throw new AppError("forbidden", "AI clients cannot write server-only fields");
  const other = Object.keys(server).find((key) => !type.serverFields?.includes(key));
  if (other !== undefined) throw new Error(`${type.id}: ${other} is not in serverFields`);
}

/** Runs the type's `checkPublish` on a copy of the item: what goes live is what was checked, nothing else. */
export async function assertMayGoLive(
  deps: SecretFreeDeps,
  actor: Actor,
  type: ContentType,
  item: Item,
): Promise<void> {
  if (type.checkPublish === undefined) return;
  const answer = await type.checkPublish({ deps, actor, item: structuredClone(item) });
  const reasons = textList(type, "checkPublish", answer);
  if (reasons.length > 0) throw new AppError("conflict", `This cannot go live yet: ${reasons.join("; ")}`);
}
