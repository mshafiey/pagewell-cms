// What theme CSS may contain: nothing that runs script or loads a file from outside the site.
// No backslash: a CSS escape could hide any of the words below (`@\69mport`, `u\72l(`).

const BAD_CSS: [RegExp, string][] = [
  [/\\/, "A backslash is not allowed in theme CSS (it could hide a word)"],
  [/@import/i, "@import is not allowed: put all CSS in theme.css"],
  [/</, "< is not allowed in CSS"],
  [/expression\s*\(|javascript:|vbscript:|behavior\s*:|-moz-binding/i, "Script in CSS is not allowed"],
  [
    /image(?:-set)?\s*\(|cross-fade\s*\(|\bsrc\s*\(/i,
    "image(), image-set(), cross-fade() and src() are not allowed: use url()",
  ],
];
const ANY_URL = /url\s*\(/gi;
const OWN_URL =
  /url\(\s*(["']?)(?![^)]*\.\.)(?:\/media\/|\/fonts\/|#|data:image\/(?:png|jpeg|webp|gif|svg\+xml)[;,])[^"'()\s]*\1\s*\)/gi;

/** Problems in CSS: no imports, no script, `url()` only to the site's own photos and fonts. */
export function cssIssues(css: string): string[] {
  const issues = BAD_CSS.filter(([re]) => re.test(css)).map(([, m]) => m);
  if ((css.match(ANY_URL) ?? []).length !== (css.match(OWN_URL) ?? []).length)
    issues.push("url() may name only the site's photos and fonts (/media/, /fonts/) or an inline image");
  return issues;
}
