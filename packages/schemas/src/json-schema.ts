import { z } from "zod";

// `\p{…}` (a Unicode class) is fine in JavaScript, but some MCP clients check tool schemas with a regex
// engine that does not know it and then refuse the whole connection. The pattern is only a hint for the
// AI: the Zod check still runs on every call.
const UNICODE_CLASS = /\\p\{/i;

/** JSON Schema of a tool input for MCP `tools/list`. Anything Zod cannot describe becomes a free object. */
export function toJsonSchema(schema: unknown): Record<string, unknown> {
  try {
    const { $schema: _ignored, ...json } = z.toJSONSchema(schema as z.ZodType, {
      io: "input",
      override: ({ jsonSchema }) => {
        if (typeof jsonSchema.pattern === "string" && UNICODE_CLASS.test(jsonSchema.pattern)) {
          delete jsonSchema.pattern;
        }
      },
    });
    return json;
  } catch {
    return { type: "object" };
  }
}
