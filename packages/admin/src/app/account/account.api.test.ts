import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { deviceName, type OpenSession, removeApp, removePasskey, signedInLongAgo } from "./account.api";

const session = (createdAt: string, current: boolean): OpenSession => ({
  ...{ id: createdAt, createdAt, lastSeenAt: createdAt, userAgent: null, current },
});

describe("my account", () => {
  it("asks for a new sign-in only when this one is older than 15 minutes", () => {
    const now = Date.parse("2026-01-01T12:00:00Z");
    const other = session("2026-01-01T08:00:00Z", false);
    expect(signedInLongAgo([other, session("2026-01-01T11:50:00Z", true)], now)).toBe(false);
    expect(signedInLongAgo([other, session("2026-01-01T11:40:00Z", true)], now)).toBe(true);
  });

  it("names a session by its browser and system", () => {
    const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0";
    expect(deviceName(`Mozilla/5.0 (Windows NT 10.0) ${chrome} Safari/537.36 Edg/140.0`)).toBe(
      "Edge on Windows",
    );
    expect(deviceName(`Mozilla/5.0 (Linux; Android 16) ${chrome} Mobile Safari/537.36`)).toBe(
      "Chrome on Android",
    );
    expect(deviceName(null)).toBe("A browser");
  });

  it("sends a password as proof only when there is one", async () => {
    const sent: unknown[] = [];
    const api = new Api(async (_path, init) => {
      sent.push(JSON.parse(String(init.body)));
      return new Response(null, { status: 204 });
    });
    await removeApp(api, "");
    await removePasskey(api, "K1", "my password");
    expect(sent).toEqual([{}, { id: "K1", password: "my password" }]);
  });
});
