import { integer, text } from "drizzle-orm/sqlite-core";

// Shared column helpers. Ids are ULIDs; times are ISO 8601 UTC strings.
export const id = () => text("id").primaryKey();
export const createdAt = () => text("created_at").notNull();
export const flag = (name: string) => integer(name, { mode: "boolean" }).notNull().default(false);
/** JSON stored as text. The type comes from the matching Zod schema in `@pagewell/schemas`. */
export const json = <T>(name: string) => text(name, { mode: "json" }).$type<T>();
