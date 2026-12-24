import type { PluginFormView } from "@pagewell/render";
import type { BlockEnvelope } from "@pagewell/schemas";
import type { BlockLoadCall } from "../modules/live/block-data.js";

// The page blocks plugins add (`ctx.blocks.add`), for the whole process, like plugin permissions.
// Core keeps them apart from its closed block union: a plugin block is checked by its own schema.

type Issue = { path: readonly PropertyKey[]; message: string };
type DataParser = {
  safeParse(
    value: unknown,
  ): { success: true; data: unknown } | { success: false; error?: { issues: readonly Issue[] } };
};

/** One plugin block: its kind (`<plugin id>-<name>`), the plugin it belongs to and how it is checked and drawn. */
export type PluginBlockEntry = {
  kind: string;
  pluginId: string;
  label: string;
  /** One sentence for the AI's design tools. */
  description: string;
  fields: DataParser;
  /** One valid `data` object: the AI's example. */
  sample: Record<string, unknown>;
  /** The theme part `section-<kind>.html` a theme gets unless it has its own. */
  template: string;
  css: string;
  /** Reads published content when the section is drawn (ADR 0047). */
  load?: (call: BlockLoadCall<unknown>) => Promise<unknown>;
  /** The visitor form the section shows now, without its switched-off fields (ADR 0093). */
  form?: (call: Omit<BlockLoadCall<unknown>, "read">) => PluginFormView | null;
  /** One line for the AI: what the loader and the form add to the section. Set with `load` or `form`. */
  adds?: string;
};

const entries = new Map<string, PluginBlockEntry>();

/** Adds plugin blocks once per process; a kind registered twice is a start error. */
export function registerPluginBlocks(list: readonly PluginBlockEntry[]): void {
  for (const entry of list) {
    if (entries.has(entry.kind)) throw new Error(`Block already registered: ${entry.kind}`);
  }
  for (const entry of list) entries.set(entry.kind, entry);
}

export const pluginBlock = (kind: string): PluginBlockEntry | undefined => entries.get(kind);
export const pluginBlockKinds = (): string[] => [...entries.keys()];
export const pluginBlockEntries = (): PluginBlockEntry[] => [...entries.values()];

/** The block with its data parsed by the plugin's schema, or the issues (paths start at `data`). */
export function checkPluginBlock(
  entry: PluginBlockEntry,
  block: BlockEnvelope,
): { issues: Issue[]; data?: BlockEnvelope } {
  const parsed = entry.fields.safeParse(block.data);
  if (!parsed.success) {
    const issues = parsed.error?.issues ?? [{ path: [], message: "Invalid" }];
    return { issues: issues.map((i) => ({ path: ["data", ...i.path], message: i.message })) };
  }
  const data = parsed.data;
  if (typeof data !== "object" || data === null || Array.isArray(data)) {
    return { issues: [{ path: ["data"], message: "A block's data is an object" }] };
  }
  const { id, type, hidden } = block;
  return { issues: [], data: { id, type, data: data as Record<string, unknown>, ...(hidden && { hidden }) } };
}
