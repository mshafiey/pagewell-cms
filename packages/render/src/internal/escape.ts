import { HrefSchema } from "@pagewell/schemas";

// Small safe-output helpers shared by the rich-text renderer and its parts.

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/** Escapes text for HTML content and quoted attribute values. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

/** Same rule as the schema (site path or http(s)), checked again here: a row may have skipped the schema. */
export function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  return HrefSchema.safeParse(href).success ? href : null;
}

/** `rel` for a link that leaves the site; empty for a site path. */
export function relFor(href: string): string {
  return /^https?:\/\//.test(href) ? ' rel="noopener noreferrer nofollow"' : "";
}

export function isPositiveInt(value: unknown): value is number {
  return Number.isInteger(value) && (value as number) > 0;
}

/** An https address or a site path, with nothing that could leave the attribute. */
export function safeMediaUrl(url: string): string | null {
  return /^(https:\/\/|\/)[^\s"'<>\\]+$/.test(url) && !url.startsWith("//") ? url : null;
}
