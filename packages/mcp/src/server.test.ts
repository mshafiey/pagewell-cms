import { describe, expect, it } from "vitest";
import { TOOL_FAILED } from "./call-tool.js";
import { ADMIN_ORIGIN, fakeRender, pageText, person, testSite } from "./mcp.test-utils.js";
import { createMcpServer } from "./server.js";
import { tool } from "./tool.js";
import { CORE_TOOLS } from "./tools/index.js";
import { HANDSHAKE_VERSIONS, STATELESS_VERSION, UNSUPPORTED_PROTOCOL_VERSION } from "./versions.js";

/** A plugin's parser need not be Zod: anything with `safeParse`. */
type TextParse = { success: true; data: { text: string } } | { success: false };
const textInput = {
  safeParse: (v: unknown): TextParse =>
    typeof (v as { text?: unknown }).text === "string"
      ? { success: true, data: v as { text: string } }
      : { success: false },
};

const stateless = { _meta: { "io.modelcontextprotocol/protocolVersion": STATELESS_VERSION } };

describe("the handshake revisions", () => {
  it("answers initialize with the version asked for when it is known", async () => {
    const site = await testSite();
    const reply = await site.rpc("initialize", { protocolVersion: "2025-06-18" });
    // Named by the address: two sites of one owner never look the same in an AI app.
    const serverInfo = { name: "site.example.test", title: "Site", websiteUrl: "https://site.example.test" };
    expect(reply.result).toMatchObject({ protocolVersion: "2025-06-18", serverInfo });
  });

  it("answers an unknown version with the newest handshake version", async () => {
    const site = await testSite();
    const reply = await site.rpc("initialize", { protocolVersion: "1999-01-01" });
    expect(reply.result).toMatchObject({ protocolVersion: HANDSHAKE_VERSIONS[0] });
  });

  it("sends the site's instructions with initialize", async () => {
    const site = await testSite();
    const { result } = await site.rpc("initialize", {});
    expect((result as { instructions: string }).instructions).toContain("drafts");
  });

  it("answers ping", async () => {
    const site = await testSite();
    expect((await site.rpc("ping")).result).toEqual({});
  });
});

describe("the stateless revision", () => {
  it("marks every result complete and names the server", async () => {
    const site = await testSite();
    const { result } = await site.rpc("tools/call", { name: "list_categories", ...stateless });
    expect(result).toMatchObject({
      resultType: "complete",
      _meta: { "io.modelcontextprotocol/serverInfo": { name: "site.example.test" } },
    });
  });

  it("gives lists a private cache hint", async () => {
    const site = await testSite();
    const { result } = await site.rpc("tools/list", stateless);
    expect(result).toMatchObject({ ttlMs: 0, cacheScope: "private", resultType: "complete" });
  });

  it("has no initialize and no ping", async () => {
    const site = await testSite();
    expect((await site.rpc("initialize", stateless)).error).toMatchObject({ code: -32601 });
    expect((await site.rpc("ping", stateless)).error).toMatchObject({ code: -32601 });
  });

  it("refuses an unknown version and lists the supported ones", async () => {
    const site = await testSite();
    const meta = { _meta: { "io.modelcontextprotocol/protocolVersion": "2099-01-01" } };
    const { error } = await site.rpc("tools/list", meta);
    expect(error).toMatchObject({
      code: UNSUPPORTED_PROTOCOL_VERSION,
      data: { requested: "2099-01-01", supported: expect.arrayContaining([STATELESS_VERSION]) },
    });
  });

  it("answers server/discover with the versions, the capabilities and the instructions", async () => {
    const site = await testSite();
    const { result } = await site.rpc("server/discover", stateless);
    expect(result).toMatchObject({
      supportedVersions: expect.arrayContaining([STATELESS_VERSION, ...HANDSHAKE_VERSIONS]),
      capabilities: { tools: {}, prompts: {}, resources: {} },
      instructions: expect.stringContaining("drafts"),
      cacheScope: "private",
    });
  });

  it("answers a missing resource with Invalid Params", async () => {
    const site = await testSite();
    const { error } = await site.rpc("resources/read", { uri: "pagewell://nothing", ...stateless });
    expect(error).toMatchObject({ code: -32602 });
  });
});

describe("messages", () => {
  it("answers a notification with nothing", async () => {
    const site = await testSite();
    const message = { jsonrpc: "2.0", method: "notifications/initialized" };
    expect(await site.server.handle(message, { deps: site.deps, actor: site.actor, siteOrigin: null })).toBe(
      null,
    );
  });

  it("refuses what is not a JSON-RPC request", async () => {
    const site = await testSite();
    const request = { deps: site.deps, actor: site.actor, siteOrigin: null };
    for (const bad of [
      null,
      [],
      { jsonrpc: "1.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", id: 1, method: "ping", params: [] },
      { jsonrpc: "2.0", id: { a: 1 }, method: "ping" },
    ]) {
      expect(await site.server.handle(bad, request)).toMatchObject({ error: { code: -32600 } });
    }
  });

  it("refuses an unknown method", async () => {
    const site = await testSite();
    expect((await site.rpc("tasks/list")).error).toMatchObject({ code: -32601 });
  });

  it("works only for an AI actor", async () => {
    const site = await testSite();
    const message = { jsonrpc: "2.0", id: 1, method: "tools/list" };
    await expect(
      site.server.handle(message, { deps: site.deps, actor: person(), siteOrigin: null }),
    ).rejects.toThrow(/AI actor/);
  });
});

describe("tools/list", () => {
  it("lists every core tool with its JSON Schema, in a fixed order", async () => {
    const site = await testSite();
    const { result } = await site.rpc("tools/list");
    const tools = (result as { tools: { name: string; inputSchema: { type: string } }[] }).tools;
    expect(tools.map((t) => t.name)).toEqual(CORE_TOOLS.map((t) => t.name));
    for (const t of tools) expect(t.inputSchema.type).toBe("object");
  });

  it("marks read tools read-only and core writes not destructive", async () => {
    const site = await testSite();
    const { result } = await site.rpc("tools/list");
    const byName = new Map(
      (result as { tools: { name: string; annotations?: object }[] }).tools.map((t) => [
        t.name,
        t.annotations,
      ]),
    );
    expect(byName.get("get_post")).toEqual({ readOnlyHint: true });
    expect(byName.get("create_draft_post")).toEqual({ readOnlyHint: false, destructiveHint: false });
  });

  it("adds extra tools after core, without hints, and calls them", async () => {
    const extra = tool({
      name: "count_letters",
      description: "Counts letters.",
      input: textInput,
      handler: async ({ text }) => ({ letters: [...text].length }),
    });
    const site = await testSite("owner", { tools: [extra] });
    const { result } = await site.rpc("tools/list");
    const last = (result as { tools: { name: string; annotations?: object }[] }).tools.at(-1);
    expect(last).toMatchObject({ name: "count_letters" });
    expect(last?.annotations).toBeUndefined();
    expect(await site.call("count_letters", { text: "سلام" })).toEqual({ letters: 4 });
  });

  it("refuses a tool registered twice", () => {
    const again = { ...CORE_TOOLS[0] } as (typeof CORE_TOOLS)[number];
    expect(() => createMcpServer({ tools: [again] })).toThrow(/registered twice/);
  });
});

describe("prompts and resources", () => {
  it("lists the prompts and reads one", async () => {
    const site = await testSite();
    const { result } = await site.rpc("prompts/list");
    expect((result as { prompts: { name: string }[] }).prompts.map((p) => p.name)).toContain("get_started");
    const got = await site.rpc("prompts/get", { name: "get_started" });
    expect(got.result).toMatchObject({ messages: [{ role: "user" }] });
    expect((await site.rpc("prompts/get", { name: "nope" })).error).toMatchObject({ code: -32602 });
  });

  it("serves every guide as a resource, the pages guide included", async () => {
    const site = await testSite();
    const { result } = await site.rpc("resources/list");
    const uris = (result as { resources: { uri: string }[] }).resources.map((r) => r.uri);
    expect(uris).toEqual(expect.arrayContaining(["pagewell://guide/pages", "pagewell://site/summary"]));
    const read = await site.rpc("resources/read", { uri: "pagewell://guide/pages" });
    expect(read.result).toMatchObject({ contents: [{ mimeType: "text/markdown" }] });
  });

  it("reads a site part as JSON", async () => {
    const site = await testSite();
    const { result } = await site.rpc("resources/read", { uri: "pagewell://site/summary" });
    const text = (result as { contents: { text: string }[] }).contents[0]?.text ?? "";
    expect(JSON.parse(text)).toMatchObject({ languages: ["en", "fa"] });
  });

  it("answers a missing resource with the handshake code", async () => {
    const site = await testSite();
    expect((await site.rpc("resources/read", { uri: "pagewell://nothing" })).error).toMatchObject({
      code: -32002,
    });
  });

  it("serves the theme preview's chat view only when the server can draw pages", async () => {
    const uri = "ui://pagewell/preview";
    const plain = await testSite();
    const without = await plain.rpc("resources/list");
    expect(JSON.stringify(without.result)).not.toContain(uri);
    const site = await testSite("owner", { render: fakeRender() });
    const { result } = await site.rpc("resources/list");
    expect((result as { resources: { uri: string }[] }).resources.map((r) => r.uri)).toContain(uri);
    const read = await site.rpc("resources/read", { uri });
    const content = (read.result as { contents: { text: string; mimeType: string }[] }).contents[0];
    expect(content?.mimeType).toBe("text/html;profile=mcp-app");
    expect(content?.text).toContain(`"${ADMIN_ORIGIN}/preview/theme/"`);
    expect(content?.text).toContain('sandbox=""');
  });
});

describe("a tool's failure", () => {
  it("is a tool error that names each bad field", async () => {
    const site = await testSite();
    const text = await site.refused("get_post", { id: 5, as: "html" });
    expect(text).toMatch(/^Invalid arguments for this tool:\nid: /);
    expect(text).toContain("\nas: ");
  });

  it("hides a bug behind a plain text and logs it", async () => {
    const broken = tool({
      name: "broken",
      description: "Fails.",
      input: textInput,
      handler: async () => {
        throw new Error("secret detail");
      },
    });
    const site = await testSite("owner", { tools: [broken] });
    const text = await site.refused("broken", { text: "x" });
    expect(text).not.toContain("secret detail");
    expect(site.logs.some((l) => l.record.message === "mcp tool failed")).toBe(true);
  });

  it("passes a service refusal on as it is", async () => {
    const site = await testSite("author");
    const args = { translations: [pageText("en", "about")], skipProfile: true };
    expect(await site.refused("create_draft_page", args)).not.toBe(TOOL_FAILED);
  });
});
