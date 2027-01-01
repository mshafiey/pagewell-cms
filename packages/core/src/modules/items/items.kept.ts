import type { ItemReader, ItemWhere } from "./items.public.js";

/** Gives the answer kept under `key`, or reads it and keeps it until the published site changes. */
export type KeepRead = <T>(key: string, read: () => Promise<T>) => Promise<T>;

/**
 * A reader that keeps its counts over the whole list (`own`: the page's own filter). Each of them reads every item of the
 * type, and the answer is the same on every page of the list. Counts of a visitor's choice are not kept: there is no
 * end to the choices.
 */
export function keptCounts(read: ItemReader, keep: KeepRead, own: ItemWhere | undefined): ItemReader {
  const whole = (where: ItemWhere | undefined) => where === undefined || where === own;
  const keyOf = (...parts: unknown[]) => JSON.stringify(parts);
  return {
    ...read,
    count: (type, locale, where) => {
      const count = () => read.count(type, locale, where);
      return whole(where) ? keep(keyOf("count", type.id, locale, where), count) : count();
    },
    values: (type, locale, field, where) => {
      const values = () => read.values(type, locale, field, where);
      return whole(where) ? keep(keyOf("values", type.id, locale, field, where), values) : values();
    },
  };
}
