import type { ExportPart, ExportRowTable } from "@pagewell/schemas";
import type { Db } from "../../db/db.js";
import * as t from "../../db/schema/index.js";

/**
 * Tables in an export, by part and name. An allowlist on purpose: sessions, passwords, second
 * factors, sign-in links, recovery codes, OAuth and the audit log never leave the database.
 * `restore.test.ts` names every table left out. The business profile draft is in it: only people
 * with `settings:manage` can export. Built-in roles and content types come from migrations.
 * Parts keep one request under the query budget (one statement per table).
 */
const EXPORT_PARTS = {
  site: {
    settings: t.settings,
    users: t.users,
    user_roles: t.userRoles,
    categories: t.categories,
    category_translations: t.categoryTranslations,
    tags: t.tags,
    tag_translations: t.tagTranslations,
    menus: t.menus,
    lists: t.lists,
    themes: t.themes,
    business_profile: t.businessProfile,
    redirects: t.redirects,
  },
  content: {
    posts: t.posts,
    post_translations: t.postTranslations,
    post_tags: t.postTags,
    post_plugin_fields: t.postPluginFields,
    pages: t.pages,
    page_translations: t.pageTranslations,
    form_messages: t.formMessages,
    items: t.items,
  },
  media: {
    media: t.media,
    media_translations: t.mediaTranslations,
  },
} satisfies Record<ExportPart, object>;

const { users: _users, user_roles: _roles, ...site } = EXPORT_PARTS.site;
/** The tables a restore writes: all of an export but the accounts. */
export const EXPORT_TABLES = {
  ...site,
  ...EXPORT_PARTS.content,
  ...EXPORT_PARTS.media,
} satisfies Record<ExportRowTable, object>;
/** Their names, as in the database. */
export const IMPORT_TABLES = Object.keys(EXPORT_TABLES) as ExportRowTable[];

export const EXPORT_PART_NAMES = Object.keys(EXPORT_PARTS) as ExportPart[];
export type ExportTables = Record<string, unknown[]>;

/** Every row of every table in `part`: one select per table. */
export async function readExportPart(db: Db, part: ExportPart): Promise<ExportTables> {
  const entries = Object.entries(EXPORT_PARTS[part]);
  const rows = await Promise.all(entries.map(([, table]) => db.select().from(table)));
  return Object.fromEntries(entries.map(([name], i) => [name, rows[i] as unknown[]]));
}
