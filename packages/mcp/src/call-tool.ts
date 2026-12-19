import { AppError, type Deps } from "@pagewell/core";
import type { McpCall, McpTool, ParseIssue, ViewAnswer } from "./tool.js";
import { CORE_TOOLS } from "./tools/index.js";

const text = (value: string, isError = false) => ({ content: [{ type: "text", text: value }], isError });

/**
 * ADR 0007: a tool that would publish, delete or change settings does not exist. An AI that asks for one
 * gets told plainly what to do, instead of "unknown tool", so it can tell the person.
 */
const FORBIDDEN_TOOL = /publish|delete|remove|trash|restore|schedule|setting|user|role|plugin|redirect|menu/i;
export const REFUSAL =
  "AI assistants can only create and edit drafts. Use submit_for_review to ask a person (publish, home page), or ask them in the admin panel.";
export const TOOL_FAILED =
  "The site could not do this (an error on our side). Check your input, or try again later.";

const MAX_ISSUES = 20;
const MAX_ISSUE_LENGTH = 300;
const MAX_IGNORED = 10;

/** Every problem at once as "field: reason", so the AI can fix all of them in one retry. Never the input value. */
function invalidArguments(issues: readonly ParseIssue[]): string {
  const line = (i: ParseIssue) =>
    `${i.path.map(String).join(".") || "(input)"}: ${i.message}`.slice(0, MAX_ISSUE_LENGTH);
  const lines = issues.slice(0, MAX_ISSUES).map(line);
  return `Invalid arguments for this tool:\n${lines.length ? lines.join("\n") : "check the input schema from tools/list"}`;
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The tool's own fields. A tool that reshapes its input still used every field of the object before the transform. */
function inputFields(input: unknown): Set<string> {
  const before = isObject(input) && isObject(input.in) ? input.in : input;
  const shape = isObject(before) && isObject(before.shape) ? before.shape : {};
  return new Set(Object.keys(shape));
}

/**
 * A write tool drops a top-level field it does not know (`status`, `publishedAt`). The save stays, and the
 * answer says which fields were ignored, so the AI does not think it published something.
 */
function withIgnored(result: unknown, sent: unknown, parsed: unknown, input: unknown): unknown {
  if (!isObject(result) || !isObject(sent) || !isObject(parsed)) return result;
  const fields = inputFields(input);
  const ignored = Object.keys(sent).filter((key) => !Object.hasOwn(parsed, key) && !fields.has(key));
  if (!ignored.length) return result;
  const names = ignored.slice(0, MAX_IGNORED).map((key) => key.slice(0, 40));
  const warning = `ignored: ${names.join(", ")} (this tool has no such field; nothing was done with it)`;
  const before = Array.isArray(result.warnings) ? result.warnings : [];
  return { ...result, warnings: [warning, ...before] };
}

/** A tool's answer as MCP content. A view's part goes to `_meta`: the model reads only the short part. */
function answerOf(found: McpTool, result: unknown, args: unknown, parsed: unknown) {
  if (found.ui) {
    const { forModel, forView } = result as ViewAnswer;
    return { ...text(JSON.stringify(forModel)), _meta: { view: forView } };
  }
  // Read tools are strict and refuse an unknown field by name; core write tools keep open inputs. A plugin's
  // parser may rename a field, which would look ignored, so only core tools get the note.
  const open = CORE_TOOLS.includes(found) && !found.readOnly;
  return text(JSON.stringify((open ? withIgnored(result, args, parsed, found.input) : result) ?? null));
}

function failure(deps: Deps, name: string, err: unknown) {
  if (!(err instanceof AppError)) {
    // A bug inside a tool is a plain tool error for the AI; no details leave the server. The logger strips
    // query values from failed queries.
    deps.log.error("mcp tool failed", { tool: name, error: err });
    return text(TOOL_FAILED, true);
  }
  const fields = err.fields ? ` ${JSON.stringify(err.fields)}` : "";
  return text(`${err.message}${fields}`, true);
}

/** `tools/call`: find, parse, run. Every failure is a tool result with `isError`, never a protocol error. */
export async function callTool(
  tools: readonly McpTool[],
  call: McpCall,
  params: Record<string, unknown> | undefined,
) {
  const name = typeof params?.name === "string" ? params.name : "";
  const found = tools.find((t) => t.name === name);
  if (!found) return text(FORBIDDEN_TOOL.test(name) ? REFUSAL : `Unknown tool: ${name.slice(0, 60)}`, true);
  const args = params?.arguments ?? {};
  const parsed = found.input.safeParse(args);
  if (!parsed.success) return text(invalidArguments(parsed.error?.issues ?? []), true);
  try {
    const result = await found.handler(parsed.data as never, call);
    return answerOf(found, result, args, parsed.data);
  } catch (err) {
    return failure(call.deps, name, err);
  }
}
