import type { Actor, Deps } from "@pagewell/core";
import type { Guide } from "@pagewell/knowledge";

/** What a tool handler gets besides its parsed input. Built per request by the handler. */
export type McpCall = {
  deps: Deps;
  /** The AI client, acting for one person. The services check every right with it. */
  actor: Actor;
  /** Base address of the admin app, for the "open this link" answers (no trailing slash). */
  adminUrl: string;
  /** The public site's address, or null when it is not known. */
  siteOrigin: string | null;
  /** Every tool this server offers now (core, server and plugin tools), so `get_started` can name them. */
  toolNames: readonly string[];
  /** Every guide `get_guide` can read, by id. */
  guides: Readonly<Record<string, Guide>>;
};

/** A parse failure: each issue's path and reason (never the input value). */
export type ParseIssue = { path: readonly PropertyKey[]; message: string };
/** `error` is optional: a plugin's parser need not be Zod. */
type Failure = { success: false; error?: { issues: readonly ParseIssue[] } };
type Parser<I> = { safeParse(value: unknown): { success: true; data: I } | Failure };

export type McpTool = {
  name: string;
  description: string;
  /** Only reads: AI apps may then call it without asking the person each time (`readOnlyHint`). */
  readOnly?: boolean;
  /**
   * A view (MCP Apps resource URI) the AI app shows with this tool's answer. The handler then answers a
   * `ViewAnswer`; the server that offers the tool also serves the view's resource.
   */
  ui?: string;
  /** Zod schema (or any parser with `safeParse`) of the arguments. */
  input: Parser<unknown>;
  handler(input: never, call: McpCall): Promise<unknown>;
};

/** The answer of a tool with a view: what the model reads, and what only the view gets (`_meta.view`). */
export type ViewAnswer = { forModel: unknown; forView: unknown };

/** Typed helper: the handler gets the parsed input of its own schema. */
export function tool<I>(def: {
  name: string;
  description: string;
  readOnly?: boolean;
  ui?: string;
  input: Parser<I>;
  handler(input: I, call: McpCall): Promise<unknown>;
}): McpTool {
  return def as McpTool;
}
