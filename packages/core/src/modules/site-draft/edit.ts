import { AppError } from "../../errors.js";

/** Refuses change number `i` of the call; nothing of the call is kept. */
export const refuse = (i: number, message: string): never => {
  throw new AppError("validation", "A change could not be made, see the list", {
    [`changes.${i}`]: [message],
  });
};

/** `item` after the entry with id `after`; null = first, undefined = last. Null when there is no such entry. */
export function placeAfter<T extends { id: string }>(
  list: readonly T[],
  item: T,
  after: string | null | undefined,
): T[] | null {
  if (after === undefined) return [...list, item];
  if (after === null) return [item, ...list];
  const at = list.findIndex((x) => x.id === after);
  return at < 0 ? null : [...list.slice(0, at + 1), item, ...list.slice(at + 1)];
}

/**
 * A copy of `target` with `value` at `path`; undefined takes the field or list entry out. Null when the path
 * leads nowhere. Only own fields are followed, and the result is checked by the schemas afterwards.
 */
export function setAt(target: unknown, path: readonly string[], value: unknown): unknown {
  const [key, ...rest] = path;
  if (key === undefined) return value;
  if (Array.isArray(target)) return setEntry(target, Number(key), rest, value);
  if (typeof target !== "object" || target === null) return null;
  const { [key]: child, ...others } = Object.hasOwn(target, key)
    ? (target as Record<string, unknown>)
    : { ...target, [key]: undefined };
  const next = setAt(child === undefined && rest.length > 0 ? {} : child, rest, value);
  if (next === null) return null;
  return next === undefined ? others : { ...target, [key]: next };
}

/** The same for a list: entry `i`, or a new last one. */
function setEntry(list: unknown[], i: number, rest: string[], value: unknown) {
  const isNew = i === list.length && rest.length === 0;
  if (!(i in list) && !isNew) return null;
  const entry = setAt(list[i], rest, value);
  if (entry === null) return null;
  return entry === undefined
    ? list.filter((_, n) => n !== i)
    : [...list.slice(0, i), entry, ...list.slice(i + 1)];
}
