import type { Item } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { PluginDeps } from "./contract.js";

/** The names of an item's top-level fields. */
export type FieldName<T> = keyof NonNullable<T> & string;

/**
 * What `checkPublish` gets: a copy of the item exactly as it would go live. `data` was checked by the schema of
 * the day it was saved, maybe not by today's, so any field may be missing.
 */
export type ItemPublishCall<T> = {
  deps: PluginDeps;
  actor: Actor;
  item: Item & { data: Partial<NonNullable<T>> };
};

/** The rules a content type adds to every save and publish of its items, whatever the way in (ADR 0080). */
export type ItemRules<T, Name extends string = string> = {
  /**
   * May refuse to make an item live: each reason is a short text the person reads, an empty list lets it go
   * live. It runs in every publish, on the version that goes live. It only reads. Any other answer is an error.
   */
  checkPublish?(call: ItemPublishCall<T>): readonly string[] | Promise<readonly string[]>;
  /**
   * Fields only the plugin's own code writes, with the last argument of `saveItemDraft`. A save from a screen or
   * a tool keeps the stored value. The schema must take data without them, and "missing" must be the safe state
   * (not signed off): a value that no longer fits the schema is dropped.
   */
  serverFields?: readonly Name[];
  /**
   * The names of the `stored` server-only fields a new draft keeps; without it all of them stay. For example,
   * leave out a sign-off that was about other words. `draft` is the new data without these fields.
   */
  serverFieldsOnSave?(
    stored: Partial<NonNullable<T>>,
    draft: Partial<NonNullable<T>>,
  ): readonly string[] | Promise<readonly string[]>;
};
