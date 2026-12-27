import { checkTheme } from "@pagewell/render";
import {
  type ExportRows,
  LISTS_MAX,
  ListSchema,
  MEDIA_EXTENSIONS,
  MEDIA_MAX_BYTES,
  ThemeSchema,
} from "@pagewell/schemas";
import { parseBlocks } from "../../blocks/registry.js";
import { mediaKeyFromPath } from "../media/media.rules.js";
import { MAX_REDIRECTS } from "../redirects/redirects.repo.js";
import { createsLoop } from "../redirects/redirects.rules.js";
import { type Findings, issueText, quoted, rowName } from "./restore.rows.js";

// The rules that need more than one row, or the same checks a save in the admin runs.

/** Each category's parents end at the top: a circle would hang every page that walks them. */
function checkCategoryTree({ categories }: ExportRows, problems: string[]) {
  const parents = new Map(categories.map((c) => [c.id, c.parentId]));
  const inCircle = categories.find(({ id }) => {
    let at = parents.get(id) ?? null;
    for (let steps = 0; at !== null && steps < parents.size; steps++) at = parents.get(at) ?? null;
    return at !== null;
  });
  if (inCircle) problems.push(`Category (${inCircle.id}): its parent categories go in a circle`);
}

/** Pages and posts share one address space; at most one page is the home page. */
function checkAddresses(rows: ExportRows, problems: string[]) {
  const seen = new Set<string>();
  for (const table of ["post_translations", "page_translations"] as const) {
    for (const row of rows[table]) {
      const address = `/${row.locale}/${row.slug}/`;
      if (seen.has(address))
        problems.push(`${rowName(table, row)}: another page or post has the address ${address}`);
      seen.add(address);
    }
  }
  if (rows.pages.filter((p) => p.isHome).length > 1) problems.push("More than one page is the home page");
}

function checkStates(rows: ExportRows, problems: string[]) {
  for (const table of ["posts", "pages"] as const) {
    for (const row of rows[table]) {
      if (row.status === "published" && !row.publishedAt)
        problems.push(`${rowName(table, row)}: published, but without a publish date`);
      if (row.status === "scheduled" && !row.publishAt)
        problems.push(`${rowName(table, row)}: scheduled, but without a date`);
    }
  }
}

function checkRedirects({ redirects }: ExportRows, problems: string[]) {
  if (redirects.length > MAX_REDIRECTS) problems.push(`More than ${MAX_REDIRECTS} redirects`);
  const map = new Map(redirects.map((r) => [r.fromPath, r.toPath]));
  for (const row of redirects) {
    if (createsLoop(map, row.fromPath, row.toPath))
      problems.push(`${rowName("redirects", row)}: it leads back to itself`);
  }
}

/** Only the addresses core itself gives: `media/<year>/<month>/<id>.<ext>`, with the ending of its type. */
function checkMedia({ media }: ExportRows, problems: string[]) {
  for (const row of media) {
    const name = rowName("media", row);
    const original = mediaKeyFromPath(`/${row.key}`) !== null && !/-\d+\.\w+$/.test(row.key);
    if (!original || !MEDIA_EXTENSIONS[row.mimeType].some((ext) => row.key.endsWith(`.${ext}`)))
      problems.push(`${name}: ${quoted(row.key)} is not the address of a media file`);
    if (row.mimeType === "application/pdf" && row.variants.length > 0)
      problems.push(`${name}: a PDF has no smaller copies`);
    if (row.size > MEDIA_MAX_BYTES[row.mimeType]) problems.push(`${name}: the file is too large`);
    if (row.variantBytes > row.size * row.variants.length)
      problems.push(`${name}: its smaller copies are larger than the file`);
  }
}

/** The theme's shape and every rule of the theme check: a file with a script or a load is refused. */
function checkThemes({ themes }: ExportRows, problems: string[]) {
  for (const row of themes) {
    const parsed = ThemeSchema.safeParse({ name: row.name, files: row.files });
    if (!parsed.success) {
      problems.push(...parsed.error.issues.map((issue) => `Theme: ${issueText(issue)}`));
      continue;
    }
    const errors = checkTheme(parsed.data.files).filter((issue) => issue.level === "error");
    problems.push(...errors.map((issue) => `Theme file ${issue.file}: ${issue.message}`));
  }
}

function checkLists({ lists }: ExportRows, problems: string[]) {
  if (lists.length > LISTS_MAX) problems.push(`More than ${LISTS_MAX} lists`);
  for (const row of lists) {
    const parsed = ListSchema.safeParse(row.data);
    if (parsed.success) row.data = parsed.data;
    else problems.push(...parsed.error.issues.map((issue) => `List (${row.id}): ${issueText(issue)}`));
  }
}

/**
 * The sections of every page, by the schemas of core and of the installed plugins. A field this version does not
 * know is left out with a note. Sections of a plugin in `missing` (not installed here) are skipped with one.
 */
export function checkSections(
  rows: ExportRows,
  missing: readonly string[],
  { problems, notes }: Findings,
): void {
  const ofMissing = (type: string) => missing.some((id) => type.startsWith(`${id}-`));
  for (const row of rows.page_translations) {
    const name = rowName("page_translations", row);
    const kept = row.blocks.filter((b) => !ofMissing(b.type));
    for (const { type } of row.blocks.filter((b) => ofMissing(b.type)))
      notes.push(`${name}: skipped a section of an app that is not installed (${quoted(type)})`);
    const parsed = parseBlocks(kept);
    if (parsed.ok) {
      const strict = parseBlocks(kept, { strict: true });
      if (!strict.ok) notes.push(...strict.issues.map((i) => `${name}: left out ${i.path} of ${i.block}`));
      row.blocks = parsed.blocks;
      continue;
    }
    problems.push(...parsed.issues.map((i) => `${name}, section ${i.block}: ${i.path}: ${i.message}`));
  }
}

/** Every rule of the content that does not depend on plugins. */
export function checkContent(rows: ExportRows, problems: string[]): void {
  checkCategoryTree(rows, problems);
  checkAddresses(rows, problems);
  checkStates(rows, problems);
  checkRedirects(rows, problems);
  checkMedia(rows, problems);
  checkThemes(rows, problems);
  checkLists(rows, problems);
}
