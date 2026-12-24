import { describe, expect, it } from "vitest";
import { Api, ApiError } from "../core/api";
import { changeSample, loadSample, startSample, stopSample } from "./sample.api";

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
  it("load another sample in place of the one that is on", async () => {
    const { api, calls } = fakeApi();
    await loadSample(api, "company");
    expect(calls).toEqual([{ path: "/api/admin/sandbox/switch", body: '{"preset":"company"}' }]);
  });

  it("start a sample on an empty site", async () => {
    const { api, calls } = fakeApi();
    await startSample(api, "personal");
    expect(calls).toEqual([{ path: "/api/admin/sandbox/start", body: '{"preset":"personal"}' }]);
  });

  it("stop the sample on its own route", async () => {
    const { api, calls } = fakeApi();
    await stopSample(api);
    expect(calls[0]?.path).toBe("/api/admin/sandbox/stop");
  });

  it("read the state again after a refusal, and keep the refusal", async () => {
    const now = { active: true, preset: "company", canStart: false, presets: ["personal", "company"] };
    const api = new Api(async (_path, init) =>
      init.method === "POST"
        ? Response.json(
            { error: { code: "conflict", message: "A sample site is already on" } },
            { status: 409 },
          )
        : Response.json(now),
    );
    const answer = await changeSample(api, () => loadSample(api, "personal"));
    expect(answer.view).toEqual(now);
    expect(answer.error).toEqual(new ApiError(409, "conflict", "A sample site is already on"));
  });
});
