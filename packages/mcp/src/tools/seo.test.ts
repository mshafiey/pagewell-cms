import { describe, expect, it } from "vitest";
import { testSite } from "../mcp.test-utils.js";
import { SEO_FIXES, SEO_TOOLS } from "./seo.js";

// The owner's AI reads the SEO state and gaps; it changes nothing.

describe("check_seo", () => {
  it("lists the gaps, each with what the AI may do, and is read only", async () => {
    const site = await testSite();
    const audit = await site.call("check_seo");
    expect(audit).toMatchObject({ score: 0, aiAccess: { search: true, training: false } });
    expect(audit.gaps).toEqual([
      { kind: "nothing_published", count: 1, items: [], fix: SEO_FIXES.nothing_published },
      { kind: "no_ownership_code", count: 1, items: [], fix: SEO_FIXES.no_ownership_code },
    ]);
    expect(SEO_TOOLS.every((t) => t.readOnly)).toBe(true);
  });

  it("gives the same state without lists in get_site_info part seo", async () => {
    const site = await testSite();
    const seo = await site.call("get_site_info", { part: "seo" });
    expect(seo).toMatchObject({ ownershipCodes: { google: false, bing: false }, level: "getting_there" });
    expect(seo).not.toHaveProperty("gaps");
    expect(seo.note).toMatch(/^Read only/);
  });
});
