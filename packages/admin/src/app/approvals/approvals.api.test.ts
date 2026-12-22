import type { ApprovalItem, Proposal } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { approveRequest, canAnswer, changesPath, listedChanges, sendBackRequest } from "./approvals.api";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const AT = "2026-12-20T10:00:00.000Z";
const SEEN = "2026-12-20T11:00:00.000Z";
const page: ApprovalItem = { type: "page", id: ID, title: "About", note: null, at: AT };
const suggestion = (kind: Proposal["kind"], data: unknown): ApprovalItem => ({
  ...page,
  type: "proposal",
  proposal: { id: ID, kind, data, updatedAt: SEEN } as Proposal,
});

describe("approval requests", () => {
  it("approves the version of a page the person saw, and sends it back to draft with the reason", () => {
    expect(approveRequest(page, SEEN)).toEqual({
      path: `pages/${ID}/transition`,
      body: { to: "published", baseRevision: SEEN },
    });
    expect(sendBackRequest(page, "Shorter, please")).toEqual({
      path: `pages/${ID}/transition`,
      body: { to: "draft", note: "Shorter, please" },
    });
  });

  it("answers a proposal on its own routes with the version the person saw", () => {
    const proposal = { ...page, type: "proposal" as const };
    expect(approveRequest(proposal, SEEN)).toEqual({
      path: `proposals/${ID}/approve`,
      body: { updatedAt: SEEN },
    });
    expect(sendBackRequest(proposal, "No").path).toBe(`proposals/${ID}/send-back`);
  });

  it("leaves the profile draft to its own screen", () => {
    expect(canAnswer({ ...page, type: "profile", id: null })).toBe(false);
    expect(canAnswer(page)).toBe(true);
  });
});

describe("what an item changes", () => {
  it("comes from the server for posts, pages and changes of live ones", () => {
    expect(changesPath(page)).toBe(`approvals/page/${ID}/changes`);
    expect(changesPath(suggestion("post_change", {}))).toBe(`proposals/${ID}/changes`);
    expect(changesPath(suggestion("tag", {}))).toBeNull();
  });

  it("shows every link of a proposed menu, with the web address of an outside link", () => {
    const home = { label: "Home", target: { kind: "page", id: ID }, children: [] };
    const shop = { label: "Shop", target: { kind: "url", href: "https://example.com" } };
    const data = { key: "main", locale: "en", before: [home], items: [{ ...home, children: [shop] }] };
    const { languages, updatedAt } = listedChanges(suggestion("menu", data));
    expect(updatedAt).toBe(SEEN);
    expect(languages[0]?.changes[0]).toMatchObject({
      before: ["Home (page)"],
      after: ["Home (page)", "– Shop (https://example.com)"],
    });
  });

  it("shows a proposed tag in every language", () => {
    const translations = [
      { locale: "en", name: "Summer", slug: "summer" },
      { locale: "de", name: "Sommer", slug: "sommer" },
    ];
    const { languages } = listedChanges(suggestion("tag", { translations }));
    expect(languages.map((l) => l.changes[0]?.after)).toEqual([
      ["Summer", "summer"],
      ["Sommer", "sommer"],
    ]);
  });
});
