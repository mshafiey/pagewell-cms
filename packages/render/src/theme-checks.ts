import { THEME_REQUIRED_FILES, THEME_WORDS_FILE, type ThemeFiles, type ThemeIssue } from "@pagewell/schemas";
import { cssIssues } from "./internal/theme-css.js";
import { markupIssues } from "./internal/theme-markup.js";
import { readThemeWords } from "./page/theme-words.js";
import { type Node, parseTemplate, type Template, TemplateError } from "./theme-engine.js";

/** The parts the platform draws, and `body`: the route's template inside the layout. */
export const PLATFORM_PARTS = new Set([
  "pw.contactForm",
  "pw.search",
  "pw.languages",
  "pw.pager",
  "pw.picture",
  "pw.pictureHalf",
  "pw.pictureCard",
  "pw.pictureSmall",
  "pw.logo",
  "body",
  // `{{>section}}`: the section at hand by its kind, unless the theme has its own `section.html`.
  "section",
]);

function partNames(t: Template, out = new Set<string>()): Set<string> {
  for (const n of t as Node[]) {
    if (typeof n === "string") continue;
    if (n.k === "part") out.add(n.name);
    if (n.k === "sec" || n.k === "not") partNames(n.body, out);
  }
  return out;
}

const error = (file: string, message: string, at?: number): ThemeIssue => ({
  file,
  level: "error",
  message,
  ...(at !== undefined && at >= 0 && { at }),
});

/** Parses every template; a file that does not parse is an error with its position. */
function parseAll(files: ThemeFiles, issues: ThemeIssue[]): Map<string, Template> {
  const parsed = new Map<string, Template>();
  for (const [name, src] of Object.entries(files)) {
    if (!name.endsWith(".html")) continue;
    try {
      parsed.set(name.slice(0, -5), parseTemplate(src));
    } catch (e) {
      if (!(e instanceof TemplateError)) throw e;
      issues.push(error(name, e.message, e.at));
    }
    for (const m of markupIssues(src)) issues.push(error(name, m));
  }
  return parsed;
}

/**
 * Everything wrong with a theme. `sectionKinds`: the kinds of section the site shows; a kind without its
 * `section-<kind>.html` is a note (that section shows nothing).
 */
export function checkTheme(files: ThemeFiles, sectionKinds: readonly string[] = []): ThemeIssue[] {
  const issues: ThemeIssue[] = [];
  for (const f of THEME_REQUIRED_FILES) if (!(f in files)) issues.push(error(f, "This file is missing"));
  const parsed = parseAll(files, issues);
  for (const m of cssIssues(files["theme.css"] ?? "")) issues.push(error("theme.css", m));
  const words = readThemeWords(files);
  if ("error" in words) issues.push(error(THEME_WORDS_FILE, words.error));
  issues.push(...missingParts(parsed), ...missingSections(parsed, sectionKinds));
  return issues;
}

/** A `{{>part}}` that is neither a platform part nor a file of the theme. */
function missingParts(parsed: Map<string, Template>): ThemeIssue[] {
  const issues: ThemeIssue[] = [];
  for (const [name, t] of parsed) {
    for (const part of partNames(t)) {
      if (PLATFORM_PARTS.has(part) || parsed.has(part)) continue;
      const fix = part.startsWith("pw.") ? "not a platform part" : `add ${part}.html`;
      issues.push(error(`${name}.html`, `{{>${part}}} names no file: ${fix}`));
    }
  }
  return issues;
}

function missingSections(parsed: Map<string, Template>, kinds: readonly string[]): ThemeIssue[] {
  return [...new Set(kinds)]
    .filter((kind) => !parsed.has(`section-${kind}`))
    .map((kind) => ({
      file: `section-${kind}.html`,
      level: "note",
      message: `The site has ${kind} sections; without this file they show nothing`,
    }));
}
