import { describe, expect, it } from "vitest";
import { testSite } from "../public/public.test-utils.js";
import { temporaryThings } from "./temporary.js";

const FREE = "https://site.acme.workers.dev";
const OWN = "https://www.example.com";

describe("temporaryThings", () => {
  it("tells the owner about the free address and the shared sender", () => {
    const of = (adminOrigin: string, sharedEmail?: boolean) =>
      temporaryThings({ adminOrigin, ...(sharedEmail && { sharedEmail }) }, "owner");
    expect(of(FREE, true)).toEqual({ address: true, email: true });
    expect(of(FREE)).toEqual({ address: true, email: false });
    expect(of(OWN, true)).toEqual({ address: false, email: true });
    expect(of(OWN)).toEqual({ address: false, email: false });
  });

  it("knows a name that only looks like the free address, and a broken one", () => {
    expect(temporaryThings({ adminOrigin: "https://workers.dev.example.com" }, "owner").address).toBe(false);
    expect(temporaryThings({ adminOrigin: "" }, "owner").address).toBe(false);
  });

  it("tells nobody but the owner", () => {
    for (const role of ["admin", "editor", "author", "ai_assistant"] as const)
      expect(temporaryThings({ adminOrigin: FREE, sharedEmail: true }, role)).toEqual({
        address: false,
        email: false,
      });
  });
});

describe("GET /api/admin/settings/temporary", () => {
  it("needs a session and answers the two facts", async () => {
    const { call, cookie } = await testSite(["en"]);
    expect((await call("GET", "/api/admin/settings/temporary")).status).toBe(401);
    const res = await call("GET", "/api/admin/settings/temporary", { cookie });
    expect(await res.json()).toEqual({ address: false, email: false });
  });
});
