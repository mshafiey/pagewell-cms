import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { mayManageWebhook, readWebhook, removeWebhook, rotateWebhookSecret, setWebhook } from "./webhook.api";

const HOOK = "https://receiver.example.com/hooks/pagewell";

/** An API that answers `answer` to every call and records what was sent. */
function fakeApi(answer: Response) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const api = new Api(async (path, init) => {
    calls.push({ method: init.method ?? "", path, body: init.body });
    return answer;
  });
  return { api, calls };
}

describe("the webhook calls of the admin", () => {
  it("read null while no webhook is set", async () => {
    expect(await readWebhook(fakeApi(Response.json({ webhook: null })).api)).toBeNull();
  });

  it("send the address on a set and give back the secret", async () => {
    const answer = { url: HOOK, host: "receiver.example.com", secret: "s3cret" };
    const { api, calls } = fakeApi(Response.json(answer));
    expect(await setWebhook(api, HOOK)).toEqual(answer);
    expect(calls).toEqual([
      { method: "PUT", path: "/api/admin/webhook", body: JSON.stringify({ url: HOOK }) },
    ]);
  });

  it("rotate and remove on their own routes", async () => {
    const rotate = fakeApi(Response.json({}));
    await rotateWebhookSecret(rotate.api);
    expect(rotate.calls[0]).toMatchObject({ method: "POST", path: "/api/admin/webhook/rotate" });
    const remove = fakeApi(new Response(null, { status: 204 }));
    await removeWebhook(remove.api);
    expect(remove.calls[0]).toMatchObject({ method: "DELETE", path: "/api/admin/webhook" });
  });
});

describe("the webhook menu link", () => {
  it("shows for owners and admins only", () => {
    expect(["owner", "admin", "editor", "author", undefined].map(mayManageWebhook)).toEqual([
      true,
      true,
      false,
      false,
      false,
    ]);
  });
});
