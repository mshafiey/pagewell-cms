import { NAMED_TOOLS } from "@pagewell/knowledge";
import { describe, expect, it } from "vitest";
import { fakeRender } from "./mcp.test-utils.js";
import { createMcpServer } from "./server.js";
import { CORE_TOOLS } from "./tools/index.js";

// The guides and instructions send the AI to tools by name. A renamed or dropped tool must fail here,
// not leave a guide pointing at nothing.

const RENDER_TOOLS = ["get_site_data", "preview_theme"];

describe("the tools the texts name", () => {
  it("are all registered when the server can draw pages", () => {
    const names = createMcpServer({ render: fakeRender() }).tools.map((t) => t.name);
    for (const name of NAMED_TOOLS) expect(names, name).toContain(name);
  });

  it("are core tools, except the two that need the page renderer", () => {
    const core = new Set(CORE_TOOLS.map((t) => t.name));
    expect(NAMED_TOOLS.filter((name) => !core.has(name))).toEqual(RENDER_TOOLS);
  });

  it("include every core tool, so no tool is left out of the texts", () => {
    const named = new Set<string>(NAMED_TOOLS);
    expect(CORE_TOOLS.map((t) => t.name).filter((name) => !named.has(name))).toEqual([]);
  });
});
