import { describe, expect, it } from "vitest";
import { loadTurnstile, TURNSTILE_SCRIPT, type TurnstileApi } from "./turnstile";

type FakeScript = { src: string; async: boolean; onload?: () => void; onerror?: () => void };

function fakeDocument() {
  const scripts: FakeScript[] = [];
  const doc = {
    head: { append: (node: unknown) => void scripts.push(node as FakeScript) },
    createElement: () => ({ src: "", async: false }) as unknown as HTMLScriptElement,
  };
  return { doc, scripts };
}

const api = { render: () => "w1", reset: () => {}, remove: () => {} } satisfies TurnstileApi;

describe("loadTurnstile", () => {
  it("retries after a failed load, then adds Cloudflare's script once", async () => {
    const { doc, scripts } = fakeDocument();
    const win: { turnstile?: TurnstileApi } = {};
    const failed = loadTurnstile(doc, win);
    scripts[0]?.onerror?.();
    await expect(failed).rejects.toThrow("did not load");

    const first = loadTurnstile(doc, win);
    const again = loadTurnstile(doc, win);
    expect(scripts).toHaveLength(2);
    expect(scripts[1]).toMatchObject({ src: TURNSTILE_SCRIPT, async: true });
    win.turnstile = api;
    scripts[1]?.onload?.();
    await expect(first).resolves.toBe(api);
    await expect(again).resolves.toBe(api);
  });

  it("loads only from challenges.cloudflare.com", () => {
    expect(new URL(TURNSTILE_SCRIPT).origin).toBe("https://challenges.cloudflare.com");
  });
});
