import { describe, expect, it } from "vitest";
import { Api } from "../core/api";
import { readSetupStart, setUpSite } from "./site-setup.api";

const settingsApi = (version: string) =>
  new Api(async () =>
    Response.json({
      version,
      settings: {
        siteName: [
          { locale: "en", name: "My site" },
          { locale: "fa", name: "سایت من" },
        ],
        locales: ["en", "fa"],
        defaultLocale: "fa",
      },
    }),
  );

describe("the first setup in the admin", () => {
  it("starts with an empty name on a site nobody named", async () => {
    expect(await readSetupStart(settingsApi("default"))).toEqual({ name: "", locales: ["fa", "en"] });
  });

  it("starts with the name and languages the site has, the main language first", async () => {
    const start = await readSetupStart(settingsApi("2026-01-01T00:00:00.000Z"));
    expect(start).toEqual({ name: "سایت من", locales: ["fa", "en"] });
  });

  it("sends the answers to the setup route", async () => {
    const calls: unknown[] = [];
    const api = new Api(async (path, init) => {
      calls.push([init.method, path, JSON.parse(String(init.body))]);
      return new Response(null, { status: 204 });
    });
    const input = { name: "Example", locales: ["en" as const], type: "blog" as const, samples: false };
    await setUpSite(api, input);
    expect(calls).toEqual([["POST", "/api/admin/site-setup", input]]);
  });
});
