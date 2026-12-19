// Short, readable field lists from a block's JSON Schema, for the AI's "pages" guide.
type Json = Record<string, unknown>;

const ULID = "^[0-9A-HJKMNP-TV-Z]{26}$";
const isEmpty = (s: Json) => Object.keys(s).length === 0;

function range(s: Json, min: string, max: string): string {
  const lo = s[min] as number | undefined;
  const hi = s[max] as number | undefined;
  if (lo !== undefined && hi !== undefined) return lo === hi ? ` ${lo}` : ` ${lo}–${hi}`;
  if (hi !== undefined) return ` ≤${hi}`;
  return lo !== undefined ? ` ≥${lo}` : "";
}

function stringType(s: Json, name: string): string {
  if (s.const !== undefined) return JSON.stringify(s.const);
  if (Array.isArray(s.enum)) return `one of ${s.enum.map((v) => JSON.stringify(v)).join(" | ")}`;
  if (s.pattern === ULID)
    return /media/i.test(name) ? "image id (upload_media_to_draft or list_media)" : "id";
  if (typeof s.pattern === "string" && s.pattern.startsWith("^\\/")) return "link (/path)";
  // A date field says its form, not "fixed format".
  if (typeof s.pattern === "string" && s.pattern.startsWith("^\\d{4}-")) return "date (YYYY-MM-DD)";
  if (typeof s.pattern === "string") return `text${range(s, "minLength", "maxLength")} (fixed format)`;
  return `text${range(s, "minLength", "maxLength")}`;
}

function anyOfType(options: Json[], name: string): string {
  const parts = options.map((o) => typeOf(o, name));
  if (parts.some((p) => p.startsWith("link (/path)"))) return "link (/path or https://…)";
  return [...new Set(parts)].join(" or ");
}

/** One property's type in a few words. Nested objects and list items are shown inline. */
export function typeOf(s: Json, name = ""): string {
  if (isEmpty(s)) return 'rich text ({"type":"doc","content":[…]}, see the write-post guide)';
  const dflt = s.default !== undefined ? ` (default ${JSON.stringify(s.default)})` : "";
  if (Array.isArray(s.anyOf)) return anyOfType(s.anyOf as Json[], name) + dflt;
  switch (s.type) {
    case "string":
      return stringType(s, name) + dflt;
    case "number":
    case "integer":
      return `number${range(s, "minimum", "maximum")}${dflt}`;
    case "boolean":
      return `true/false${dflt}`;
    case "array":
      return `list of${range(s, "minItems", "maxItems")}: ${typeOf((s.items as Json) ?? {}, name)}${dflt}`;
    case "object":
      return `{ ${fieldList(s)} }`;
    default:
      return "value";
  }
}

/** `name*: type, …` for an object schema; `*` = required. */
export function fieldList(s: Json): string {
  const props = (s.properties as Record<string, Json> | undefined) ?? {};
  const required = new Set((s.required as string[] | undefined) ?? []);
  return Object.entries(props)
    .map(([key, prop]) => `${key}${required.has(key) ? "*" : ""}: ${typeOf(prop, key)}`)
    .join(", ");
}
