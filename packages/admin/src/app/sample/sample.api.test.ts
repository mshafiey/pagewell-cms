import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { loadSample, stopSample } from "./sample.api";

/** An API that records what was sent. */
function fakeApi() {
  const calls: { path: string; body: unknown }[] = [];
  const api = new Api(async (path, init) => {
    calls.push({ path, body: init.body });
    return Response.json({});
  });
  return { api, calls };
}

describe("the sample site calls of the admin", () => {
  it("start a sample on an empty site and switch it while one is on", async () => {
    const { api, calls } = fakeApi();
    await loadSample(api, "personal", false);
    await loadSample(api, "company", true);
    expect(calls).toEqual([
      { path: "/api/admin/sandbox/start", body: '{"preset":"personal"}' },
      { path: "/api/admin/sandbox/switch", body: '{"preset":"company"}' },
    ]);
  });

  it("stop the sample on its own route", async () => {
    const { api, calls } = fakeApi();
    await stopSample(api);
    expect(calls[0]?.path).toBe("/api/admin/sandbox/stop");
  });
});
