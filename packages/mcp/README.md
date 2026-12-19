# @pagewell/mcp

The tools the site owner's AI uses on a Pagewell site, and a stateless, transport-free MCP
handler. Each tool maps its input to a core service and shapes a short answer; the services
decide what an AI may do. The AI writes drafts only: it never publishes, deletes or changes
settings (ADR 0007).

```ts
import { createMcpServer } from "@pagewell/mcp";

const mcp = createMcpServer({ tools: pluginTools, guides: pluginGuides }); // once, at startup

// Per HTTP request, after the access token gave the AI actor:
const reply = await mcp.handle(await request.json(), { deps, actor, siteOrigin: "https://example.com" });
// reply === null → a notification: answer 202 with no body.
```

## Exports (`.`)

| Export                                                          | What it does                                                                     |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `createMcpServer(options)`, `McpServer`, `McpOptions`           | The server: tools, guides and fixed resources checked once; `handle` per request |
| `McpRequest`, `McpReply`                                        | What `handle` takes besides the message, and what it answers                     |
| `tool(def)`, `McpTool`, `McpCall`, `ViewAnswer`, `ParseIssue`   | Write a tool (plugins and the server use the same type)                          |
| `CORE_TOOLS`                                                    | The tools every site has, in their fixed order                                   |
| `REFUSAL`, `TOOL_FAILED`                                        | The texts an AI gets for a forbidden tool and for a bug inside a tool            |
| `STATELESS_VERSION`, `HANDSHAKE_VERSIONS`, `SUPPORTED_VERSIONS` | The protocol versions (ADR 0024)                                                 |
| `UNSUPPORTED_PROTOCOL_VERSION`                                  | The error code the server answers with HTTP 400                                  |

## Protocol

One JSON-RPC message per call, one reply; no sessions, no batches, no server-to-client requests.
A request with `_meta["io.modelcontextprotocol/protocolVersion"]: "2026-07-28"` gets the
stateless shape (`resultType`, server identity in `_meta`, cache hints); other requests follow
the `initialize` handshake revisions. Both get `server/discover`, `tools/*`, `prompts/*` and
`resources/*`. See ADR 0024.

## Rules

- A tool only maps input and answers; rights live in the core services, never in a tool.
- Read tools use `.strict()` input: an unknown field is refused by name. Core write tools
  accept and report unknown fields (`ignored: …`), so the AI never thinks it set a status.
- Every failure is a tool result with `isError`: a field list for bad input, the service's
  message for a refusal, and one plain sentence for a bug (the bug goes to the logger).
- Answers are short: id, status, `updatedAt`, what changed, warnings and the link for the owner.
- Tool texts name only real tools: a test checks every tool name the guides use.
- No business-type tools in core; a plugin brings its own through `options.tools`.
