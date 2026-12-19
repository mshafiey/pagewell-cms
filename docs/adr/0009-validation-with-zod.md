# 0009 Validate all input with Zod; never store or render raw HTML

- Status: proposed
- Date: 2026-12-19

## Context

Input comes from people, AI tools, plugins and visitors. One schema source keeps the API,
MCP tools, admin forms and types in line.

## Decision

- All input (params, query, body, used headers, MCP tool arguments, config file, env vars
  in adapters) is parsed with Zod schemas from `@pagewell/schemas`. Types are inferred:
  `type Post = z.infer<typeof PostSchema>`. No `any`.
- Max body size per route.
- Rich text is stored as structured JSON (a node tree), never as HTML. The renderer uses an
  allow-list of nodes and marks and safe URLs (`http`, `https`, `mailto`). Every
  interpolated value in HTML is escaped.
- Embeds: allow-listed providers only, click to load.
- Validation errors return 400 with field messages; no stack traces or SQL in replies.

## Consequences

- Raw HTML blocks are not offered; a plugin that needs one must define a safe schema.
- JSON Schema for MCP tools and admin forms is generated from the same Zod schemas.
