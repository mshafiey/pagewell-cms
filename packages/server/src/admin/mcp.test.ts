import { describe, expect, it } from "vitest";
import { createServer } from "../server.js";
import {
  ADMIN_ORIGIN,
  clientFor,
  connectAiApp,
  createTestPlatform,
  pngFile,
  setUpOwner,
} from "../server.test-utils.js";
import { createAdminApp } from "./app.js";

const app = createAdminApp();
const V = "io.modelcontextprotocol/protocolVersion";

async function connected(server: Parameters<typeof clientFor>[0] = app) {
  const platform = await createTestPlatform();
  const call = clientFor(server, platform);
  const owner = await setUpOwner(call, platform);
  const token = await connectAiApp(call, owner.cookie);
  const rpc = (message: object, headers: Record<string, string> = {}) =>
    call("POST", "/mcp", {
      origin: null,
      body: message,
      headers: { authorization: `Bearer ${token}`, ...headers },
    });
  return { platform, call, owner, token, rpc };
}

const stateless = (method: string, params: Record<string, unknown> = {}) => ({
  jsonrpc: "2.0",
  id: 1,
  method,
  params: { ...params, _meta: { [V]: "2026-07-28" } },
});
const headersFor = (method: string, name?: string) => ({
  "mcp-protocol-version": "2026-07-28",
  "mcp-method": method,
  ...(name && { "mcp-name": name }),
});

/** What the AI reads first about the site. */
async function siteSummary(rpc: Awaited<ReturnType<typeof connected>>["rpc"]) {
  const res = await rpc(
    stateless("tools/call", { name: "get_site_info", arguments: { part: "summary" } }),
    headersFor("tools/call", "get_site_info"),
  );
  const { result } = (await res.json()) as { result: { content: { text: string }[] } };
  return JSON.parse(result.content[0]?.text ?? "") as Record<string, unknown>;
}

describe("MCP over HTTP", () => {
  it("answers without a token with 401 and the resource metadata challenge", async () => {
    const { call } = await connected();
    const res = await call("POST", "/mcp", {
      origin: null,
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe(
      `Bearer resource_metadata="${ADMIN_ORIGIN}/.well-known/oauth-protected-resource", scope="ai_assistant"`,
    );
  });

  it("refuses a wrong token with error=invalid_token", async () => {
    const { call } = await connected();
    const res = await call("POST", "/mcp", {
      origin: null,
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      headers: { authorization: "Bearer not-a-token" },
    });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toContain('error="invalid_token"');
  });

  it("refuses a browser page on another origin before reading the token", async () => {
    const { call, token } = await connected();
    const res = await call("POST", "/mcp", {
      origin: "https://evil.example",
      body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
      headers: { authorization: `Bearer ${token}` },
    });
    expect(res.status).toBe(403);
  });

  it("answers a handshake revision: initialize, then tools/list", async () => {
    const { rpc } = await connected();
    const init = await rpc({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-11-25" },
    });
    expect(await init.json()).toMatchObject({ result: { protocolVersion: "2025-11-25" } });
    const list = await rpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
    const tools = ((await list.json()) as { result: { tools: { name: string }[] } }).result.tools;
    expect(tools.map((t) => t.name)).toContain("create_draft_post");
  });

  it("answers a notification with 202 and no body, and GET with 405", async () => {
    const { rpc, call, token } = await connected();
    const note = await rpc({ jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note.status).toBe(202);
    expect(await note.text()).toBe("");
    const get = await call("GET", "/mcp", { origin: null, headers: { authorization: `Bearer ${token}` } });
    expect(get.status).toBe(405);
    expect(get.headers.get("allow")).toBe("POST");
  });

  it("answers malformed JSON with a parse error and 400", async () => {
    const { platform, token } = await connected();
    const res = await app.request(
      `${ADMIN_ORIGIN}/mcp`,
      {
        method: "POST",
        body: "{",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      },
      { platform },
    );
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: -32700 } });
  });

  it("answers the stateless revision when the headers match the body", async () => {
    const { rpc } = await connected();
    const res = await rpc(stateless("tools/list"), headersFor("tools/list"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ result: { resultType: "complete", cacheScope: "private" } });
  });

  it("refuses a stateless request whose headers are missing or disagree with the body", async () => {
    const { rpc } = await connected();
    const missing = await rpc(stateless("tools/list"));
    const method = await rpc(stateless("tools/list"), headersFor("prompts/list"));
    const name = await rpc(
      stateless("tools/call", { name: "list_posts", arguments: {} }),
      headersFor("tools/call", "create_draft_post"),
    );
    for (const res of [missing, method, name]) {
      expect(res.status).toBe(400);
      expect(await res.json()).toMatchObject({ error: { code: -32600 } });
    }
  });

  it("answers an unknown protocol version with -32022 and HTTP 400", async () => {
    const { rpc } = await connected();
    const body = { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { [V]: "2099-01-01" } } };
    const res = await rpc(body);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: -32022, data: { requested: "2099-01-01" } } });
    const header = await rpc(
      { jsonrpc: "2.0", id: 2, method: "tools/list" },
      { "mcp-protocol-version": "1999-01-01" },
    );
    expect(header.status).toBe(400);
  });

  it("gives the admin's host as the site address when no other one is set", async () => {
    const { rpc } = await connected();
    expect(await siteSummary(rpc)).toMatchObject({
      siteUrl: ADMIN_ORIGIN,
      publishedFeed: { url: `${ADMIN_ORIGIN}/api/public/feed` },
    });
  });

  it("gives the public site's address when only the public options name it", async () => {
    const siteOrigin = "https://www.example.test";
    const { rpc } = await connected(createServer({ public: { siteOrigin } }));
    expect(await siteSummary(rpc)).toMatchObject({ siteUrl: siteOrigin });
  });

  it("writes a draft through a tool and never publishes", async () => {
    const { rpc, call, owner } = await connected();
    const args = {
      translations: [{ locale: "en", title: "From the AI", slug: "from-the-ai", bodyMarkdown: "Hi" }],
      skipProfile: true,
    };
    const res = await rpc(
      stateless("tools/call", { name: "create_draft_post", arguments: args }),
      headersFor("tools/call", "create_draft_post"),
    );
    const body = (await res.json()) as { result: { isError?: boolean } };
    expect(body.result.isError).toBeFalsy();
    const list = await call("GET", "/api/admin/posts", { cookie: owner.cookie });
    const items = ((await list.json()) as { items: { status: string }[] }).items;
    expect(items.map((p) => p.status)).toEqual(["draft"]);
  });

  it("counts MCP requests per connected app and person", async () => {
    const platform = await createTestPlatform({ limits: { mcp: { limit: 1, periodSeconds: 60 } } });
    const call = clientFor(app, platform);
    const owner = await setUpOwner(call, platform);
    const token = await connectAiApp(call, owner.cookie);
    const send = (clientIp: string) =>
      call("POST", "/mcp", {
        origin: null,
        clientIp,
        body: { jsonrpc: "2.0", id: 1, method: "tools/list" },
        headers: { authorization: `Bearer ${token}` },
      });
    expect((await send("192.0.2.1")).status).toBe(200);
    expect((await send("192.0.2.2")).status).toBe(429);
  });
});

describe("OAuth for AI apps", () => {
  it("publishes the metadata and sends the browser to the consent page", async () => {
    const { call } = await connected();
    const meta = await call("GET", "/.well-known/oauth-authorization-server", { origin: null });
    expect(await meta.json()).toMatchObject({
      issuer: ADMIN_ORIGIN,
      code_challenge_methods_supported: ["S256"],
    });
    const resource = await call("GET", "/.well-known/oauth-protected-resource/mcp", { origin: null });
    expect(await resource.json()).toMatchObject({
      resource: `${ADMIN_ORIGIN}/mcp`,
      resource_name: expect.stringMatching(/^[a-z.]+$/),
    });
    const go = await call("GET", "/oauth/authorize?client_id=x&state=s", { origin: null });
    expect(go.status).toBe(302);
    expect(go.headers.get("location")).toBe(`${ADMIN_ORIGIN}/admin/oauth/authorize?client_id=x&state=s`);
  });

  it("refuses a token request of an unknown grant with the RFC error body", async () => {
    const { call } = await connected();
    const res = await call("POST", "/oauth/token", {
      origin: null,
      body: new URLSearchParams({ grant_type: "password" }),
    });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: "unsupported_grant_type" });
  });

  it("lists the person's connected apps and ends one", async () => {
    const { call, owner, rpc } = await connected();
    const grants = (await (
      await call("GET", "/api/admin/oauth/grants", { cookie: owner.cookie })
    ).json()) as { id: string }[];
    expect(grants).toHaveLength(1);
    const id = grants[0]?.id;
    expect((await call("DELETE", `/api/admin/oauth/grants/${id}`, { cookie: owner.cookie })).status).toBe(
      204,
    );
    expect((await rpc({ jsonrpc: "2.0", id: 1, method: "tools/list" })).status).toBe(401);
  });
});

describe("upload link page", () => {
  it("shows the form for a link from the AI and takes one photo", async () => {
    const { rpc, call } = await connected();
    const res = await rpc({
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: { name: "get_upload_link", arguments: {} },
    });
    const text =
      ((await res.json()) as { result: { content: { text: string }[] } }).result.content[0]?.text ?? "";
    const { url } = JSON.parse(text) as { url: string };
    const path = new URL(url).pathname;

    const page = await call("GET", path, { origin: null });
    expect(page.status).toBe(200);
    expect(page.headers.get("content-security-policy")).toContain("form-action 'self'");
    expect(await page.text()).toContain('<form method="post"');

    const form = new FormData();
    form.set("file", new File([pngFile()], "photo.png", { type: "image/png" }));
    const sent = await call("POST", path, { body: form });
    expect(sent.status).toBe(200);
    expect(await sent.text()).toContain("Thank you");
    expect((await call("GET", path, { origin: null })).status).toBe(410);
  });

  it("answers an unknown link with a plain page and 410", async () => {
    const { call } = await connected();
    const res = await call("GET", "/upload/not-a-real-token", { origin: null });
    expect(res.status).toBe(410);
    expect(res.headers.get("content-type")).toContain("text/html");
  });

  it("refuses a photo sent from another origin", async () => {
    const { call } = await connected();
    const form = new FormData();
    form.set("file", new File([pngFile()], "photo.png", { type: "image/png" }));
    expect((await call("POST", "/upload/x", { body: form, origin: "https://evil.example" })).status).toBe(
      403,
    );
  });
});
