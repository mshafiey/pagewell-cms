import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { approveDraft, discardDraft, readBusiness, sendBackDraft } from "./business.api";

const SEEN = "2026-01-05T10:00:00.000Z";

describe("the Business and voice calls of the admin", () => {
  it("read the profile, and name the draft the person saw in every answer", async () => {
    const calls: unknown[][] = [];
    const api = new Api(async (path, init) => {
      calls.push([init.method, path, init.body && JSON.parse(String(init.body))]);
      return Response.json({});
    });
    await readBusiness(api);
    await approveDraft(api, SEEN);
    await sendBackDraft(api, SEEN, "Shorter, please.");
    await discardDraft(api, SEEN);
    expect(calls).toEqual([
      ["GET", "/api/admin/business", undefined],
      ["POST", "/api/admin/business/draft/approve", { draftUpdatedAt: SEEN }],
      ["POST", "/api/admin/business/draft/send-back", { draftUpdatedAt: SEEN, note: "Shorter, please." }],
      ["POST", "/api/admin/business/draft/discard", { draftUpdatedAt: SEEN }],
    ]);
  });
});
