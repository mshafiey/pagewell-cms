import type { ApprovalItem } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { approveRequest, canAnswer, sendBackRequest } from "./approvals.api";

const ID = "01JC8X2ZQ3V5W7Y9A1B3C5D7E9";
const AT = "2026-12-20T10:00:00.000Z";
const SEEN = "2026-12-20T11:00:00.000Z";
const page: ApprovalItem = { type: "page", id: ID, title: "About", note: null, at: AT };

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
