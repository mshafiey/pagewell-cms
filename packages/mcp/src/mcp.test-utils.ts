import {
  type Actor,
  AppError,
  registerSearchIndex,
  transitionPage,
  transitionPost,
  updateSettings,
} from "@pagewell/core";
import { users } from "@pagewell/core/db";
import { createTestDeps, type TestDeps } from "@pagewell/core/testing";
import type { Role } from "@pagewell/schemas";
import { expect } from "vitest";
import { createMcpServer, type McpOptions, type McpServer } from "./server.js";
import type { McpRender } from "./tools/render.js";

// Test-only helpers: a site on the in-memory database with one person, their AI and an MCP server.

export const USER = "01J00000000000000000000001";
export const SITE = "https://site.example.test";
/** The admin host, and the admin app on it. */
export const ADMIN_ORIGIN = "https://admin.example.test";
export const ADMIN = `${ADMIN_ORIGIN}/admin`;

export const person = (role: Role = "owner"): Actor => ({ type: "user", userId: USER, role });
export const aiOf = (role: Role = "owner"): Actor => ({
  type: "ai",
  userId: USER,
  role,
  clientId: "client",
  grantId: "grant",
});

export type TestSite = TestDeps & {
  server: McpServer;
  actor: Actor;
  /** Sends one JSON-RPC request and returns the reply. */
  rpc(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Calls a tool and returns its parsed answer; fails the test when the tool answered an error. */
  call(name: string, args?: Record<string, unknown>): Promise<Record<string, unknown>>;
  /** Calls a tool that must fail and returns its error text. */
  refused(name: string, args?: Record<string, unknown>): Promise<string>;
};

let nextId = 0;

/** A site with one LTR and one RTL language, the owner, and the owner's AI connected. */
export async function testSite(role: Role = "owner", options: McpOptions = {}): Promise<TestSite> {
  const t = await createTestDeps({ adminOrigin: ADMIN_ORIGIN });
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "owner", displayName: "Site Owner", createdAt: t.clock.now() });
  registerSearchIndex(t.deps);
  await updateSettings(t.deps, person(), { locales: ["en", "fa"], defaultLocale: "en" });
  const server = createMcpServer(options);
  const actor = aiOf(role);
  const rpc = async (method: string, params?: Record<string, unknown>) => {
    const request = { deps: t.deps, actor, siteOrigin: SITE };
    const reply = await server.handle({ jsonrpc: "2.0", id: ++nextId, method, params }, request);
    return reply as unknown as Record<string, unknown>;
  };
  const raw = async (name: string, args: Record<string, unknown>) => {
    const reply = await rpc("tools/call", { name, arguments: args });
    return reply.result as { content: { text: string }[]; isError: boolean };
  };
  const call = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await raw(name, args);
    expect(result.isError, result.content[0]?.text).toBe(false);
    return JSON.parse(result.content[0]?.text ?? "null");
  };
  const refused = async (name: string, args: Record<string, unknown> = {}) => {
    const result = await raw(name, args);
    expect(result.isError).toBe(true);
    return result.content[0]?.text ?? "";
  };
  return { ...t, server, actor, rpc, call, refused };
}

const paragraph = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

/** A post translation with a plain body. */
export const postText = (locale: string, slug: string, title = "Opening hours") => ({
  locale,
  title,
  slug,
  summary: "When we are open.",
  body: paragraph("We open at nine."),
});

/** A list item or translation of an answer, for reading nested fields in tests. */
export type Item = Record<string, unknown> & {
  translations: (Record<string, unknown> & { blocks: Item[] })[];
};
export const itemsOf = (answer: Record<string, unknown>) => answer.items as Item[];

let blockNo = 0;
export const blockId = () => `01J00000000000000000${String(++blockNo).padStart(6, "0")}`;

/** A page translation with one hero block. */
export const pageText = (locale: string, slug: string) => ({
  locale,
  title: "About",
  slug,
  seoTitle: "About us",
  seoDescription: "Who we are.",
  blocks: [{ id: blockId(), type: "hero", data: { heading: "Hello" } }],
});

/** Publishes a post or page as the person, the way the admin panel does. */
export async function publish(site: TestSite, type: "post" | "page", id: string) {
  const to = { to: "published" as const };
  if (type === "post") await transitionPost(site.deps, person(), id, to);
  else await transitionPage(site.deps, person(), id, to);
}

/** A page renderer stand-in: draws a tiny page and reads a one-route site map. */
export function fakeRender(): McpRender {
  return {
    drawThemePage: async (_deps, theme, path) =>
      `<!doctype html><html><head><title>${theme.name}</title></head><body>${path}</body></html>`,
    readSiteData: async (_call, { language = "en", route }) => {
      if (route && route !== `/${language}/`) throw new AppError("not_found", "No such address");
      return route ? { route, type: "home" } : { routes: [{ path: `/${language}/`, type: "home" }] };
    },
  };
}
