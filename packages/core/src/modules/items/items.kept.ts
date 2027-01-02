import type { Locale, PublishedItem } from "@pagewell/schemas";
import type { Db } from "../../db/db.js";
import {
  ITEM_IDS_MAX,
  type ItemQuery,
  type ItemReader,
  type ItemWhere,
  listLiveItemIds,
} from "./items.public.js";

/** Gives the answer kept under `key`, or reads it and keeps it until the published site changes, if it is `worth` it. */
export type KeepRead = <T>(key: string, read: () => Promise<T>, worth?: (answer: T) => boolean) => Promise<T>;

const keyOf = (...parts: unknown[]) => JSON.stringify(parts);

/**
 * A reader that keeps its counts over the whole list (`own`: the page's own filter). Each of them reads every item of the
 * type, and the answer is the same on every page of the list. A visitor's choice is kept as a whole (`chosenItems`).
 */
export function keptCounts(read: ItemReader, keep: KeepRead, own: ItemWhere | undefined): ItemReader {
  const whole = (where: ItemWhere | undefined) => where === undefined || where === own;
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

/**
 * One page of a visitor's choice and how many items the choice has (ADR 0110). Finding them reads every item of the type, so the
 * ids are kept for all pages of the choice. A choice without items is not kept: anybody could fill the store with those.
 */
export async function chosenItems(
  db: Db,
  read: ItemReader,
  keep: KeepRead,
  type: { readonly id: string },
  locale: Locale,
  { where, order, limit, offset }: ItemQuery & { limit: number; offset: number },
): Promise<{ rows: PublishedItem[]; total: number }> {
  const { ids, total } = await keep(
    keyOf("chosen", type.id, locale, where, order),
    async () => {
      const found = await listLiveItemIds(db, type, locale, {
        ...(where && { where }),
        ...(order && { order }),
      });
      // More than an offset can reach: only then the number needs a read of its own.
      const all = found.length < ITEM_IDS_MAX ? found.length : await read.count(type, locale, where);
      return { ids: found, total: all };
    },
    (answer) => answer.total > 0,
  );
  const shown = ids.slice(offset, offset + limit);
  const byId = new Map((await read.byIds(type, shown)).map((item) => [item.id, item]));
  return { rows: shown.flatMap((id) => byId.get(id) ?? []), total };
}
