import {
  EXPORT_ROW_SCHEMAS,
  type ExportRows,
  type ExportRowTable,
  type SiteExportFile,
} from "@pagewell/schemas";

// The first pass over an export file: every row by itself, then ids and references between the tables.

/** `problems` stop the import; `notes` say what an import leaves out or changes. */
export type Findings = { problems: string[]; notes: string[] };

type Raw = Record<string, unknown>;
type Rule = {
  label: string;
  /** Columns whose values together may appear only once, as in the database. */
  unique: readonly (readonly string[])[];
  /** Column → the table that must have a row with that id. */
  refs?: Readonly<Record<string, ExportRowTable>>;
  /** The table with this one's words: at least one row of it belongs to each row here. */
  words?: { table: ExportRowTable; column: string };
};

const RULES: Record<ExportRowTable, Rule> = {
  settings: { label: "Setting", unique: [["key"]] },
  categories: {
    label: "Category",
    unique: [["id"]],
    refs: { parentId: "categories" },
    words: { table: "category_translations", column: "categoryId" },
  },
  category_translations: {
    label: "Category",
    unique: [
      ["categoryId", "locale"],
      ["locale", "slug"],
    ],
    refs: { categoryId: "categories" },
  },
  tags: { label: "Tag", unique: [["id"]], words: { table: "tag_translations", column: "tagId" } },
  tag_translations: {
    label: "Tag",
    unique: [
      ["tagId", "locale"],
      ["locale", "slug"],
    ],
    refs: { tagId: "tags" },
  },
  menus: { label: "Menu", unique: [["id"], ["key", "locale"]] },
  lists: { label: "List", unique: [["id"]] },
  themes: { label: "Theme", unique: [["id"]] },
  business_profile: { label: "Business and voice", unique: [["id"]] },
  redirects: { label: "Redirect", unique: [["id"], ["fromPath"]] },
  posts: {
    label: "Post",
    unique: [["id"]],
    refs: { categoryId: "categories", coverMediaId: "media" },
    words: { table: "post_translations", column: "postId" },
  },
  post_translations: { label: "Post", unique: [["postId", "locale"]], refs: { postId: "posts" } },
  post_tags: {
    label: "Tag of a post",
    unique: [["postId", "tagId"]],
    refs: { postId: "posts", tagId: "tags" },
  },
  post_plugin_fields: {
    label: "App fields of a post",
    unique: [["postId", "pluginId"]],
    refs: { postId: "posts" },
  },
  pages: { label: "Page", unique: [["id"]], words: { table: "page_translations", column: "pageId" } },
  page_translations: { label: "Page", unique: [["pageId", "locale"]], refs: { pageId: "pages" } },
  form_messages: { label: "Message", unique: [["id"]] },
  items: { label: "App item", unique: [["id"], ["type", "locale", "slug"]] },
  media: { label: "File", unique: [["id"], ["key"]] },
  media_translations: {
    label: "Text of a file",
    unique: [["mediaId", "locale"]],
    refs: { mediaId: "media" },
  },
};

const TABLES = Object.keys(EXPORT_ROW_SCHEMAS) as ExportRowTable[];
/** The accounts of the old site: never restored (`restore.authors.ts` looks up names in `users`). */
const ACCOUNT_TABLES = ["users", "user_roles"];
const NAME_COLUMNS = ["title", "name", "filename", "slug", "fromPath", "key", "id", "postId"];

/** Words of the file in a message, short. */
export const quoted = (text: string) => `"${text.slice(0, 60)}"`;

/** A message without the invisible and control characters a file may hold: they could change the terminal. */
export const plain = (message: string) => message.replace(/[\p{Cc}\p{Cf}]/gu, "");

/** How a message names a row, for example `Page "About us" (en)`. */
export function rowName(table: ExportRowTable, row: Raw): string {
  const name = NAME_COLUMNS.map((column) => row[column]).find((v) => typeof v === "string" && v !== "");
  const locale = typeof row.locale === "string" ? ` (${row.locale.slice(0, 10)})` : "";
  return `${RULES[table].label} ${quoted(String(name ?? "without a name"))}${locale}`;
}

export type Issue = { path: readonly PropertyKey[]; message: string };

/** One problem in plain words: `slug: Invalid slug: use small letters`. */
export function issueText({ path, message }: Issue): string {
  const where = path.map(String).join(".").slice(0, 120);
  const what = message.endsWith("received undefined") ? "is missing" : message.slice(0, 300);
  return where ? `${where}: ${what}` : what;
}

function readTable(table: ExportRowTable, raw: readonly unknown[], problems: string[]): Raw[] {
  return raw.flatMap((row, i): Raw[] => {
    const parsed = EXPORT_ROW_SCHEMAS[table].safeParse(row);
    if (parsed.success) return [parsed.data];
    const isRow = typeof row === "object" && row !== null;
    const name = isRow ? rowName(table, row as Raw) : `${RULES[table].label}, row ${i + 1}`;
    problems.push(...parsed.error.issues.map((issue) => `${name}: ${issueText(issue)}`));
    return [];
  });
}

/** Every row checked by its table's schema. A table the file does not have is empty, and a note says so. */
export function readRows(tables: SiteExportFile["tables"], { problems, notes }: Findings): ExportRows {
  const known = new Set<string>([...TABLES, ...ACCOUNT_TABLES]);
  for (const name of Object.keys(tables)) {
    if (!known.has(name)) problems.push(`The file has a part this version does not know: ${quoted(name)}`);
  }
  const missing = TABLES.filter((name) => !tables[name]);
  if (missing.length > 0) notes.push(`Not in the file, so nothing to import: ${missing.join(", ")}`);
  const read = TABLES.map((name) => [name, readTable(name, tables[name] ?? [], problems)]);
  return Object.fromEntries(read) as ExportRows;
}

function checkUnique(table: ExportRowTable, rows: readonly Raw[], problems: string[]) {
  for (const columns of RULES[table].unique) {
    const seen = new Set<string>();
    for (const row of rows) {
      const value = JSON.stringify(columns.map((column) => row[column]));
      if (seen.has(value))
        problems.push(`${rowName(table, row)}: two rows have the same ${columns.join(" and ")}`);
      seen.add(value);
    }
  }
}

/** Ids that must be there once, and ids that must lead somewhere: what the database would refuse without a reason. */
export function checkReferences(rows: ExportRows, problems: string[]): void {
  const idsIn = (table: ExportRowTable, column: string) =>
    new Set((rows[table] as Raw[]).map((row) => row[column]));
  const checkLinks = (table: ExportRowTable, column: string, target: ExportRowTable) => {
    const ids = idsIn(target, "id");
    const what = RULES[target].label.toLowerCase();
    for (const row of rows[table] as Raw[]) {
      if (row[column] !== null && !ids.has(row[column]))
        problems.push(`${rowName(table, row)}: its ${what} (${row[column]}) is not in the file`);
    }
  };
  const checkWords = (table: ExportRowTable, words: NonNullable<Rule["words"]>) => {
    const worded = idsIn(words.table, words.column);
    for (const row of rows[table] as Raw[]) {
      if (!worded.has(row.id)) problems.push(`${rowName(table, row)}: it has no text in any language`);
    }
  };
  for (const table of TABLES) {
    const { refs = {}, words } = RULES[table];
    checkUnique(table, rows[table], problems);
    for (const [column, target] of Object.entries(refs)) checkLinks(table, column, target);
    if (words) checkWords(table, words);
  }
}
