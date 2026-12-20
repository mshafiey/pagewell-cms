import { describe, expect, it, vi } from "vitest";
import { BlockedUrlError, isPublicName, workerFetch } from "./fetch.js";

const init = () => ({ signal: new AbortController().signal, headers: {} });

describe("workerFetch", () => {
  it("fetches a public https name without following redirects", async () => {
    const fetcher = vi.fn(async () => new Response("ok"));
    await workerFetch(fetcher as unknown as typeof fetch)(
      new URL("https://photos.example.com/a.jpg"),
      init(),
    );
    expect(fetcher).toHaveBeenCalledWith(
      new URL("https://photos.example.com/a.jpg"),
      expect.objectContaining({ redirect: "manual" }),
    );
  });

  it.each([
    "http://photos.example.com/a.jpg",
    "https://127.0.0.1/",
    "https://2130706433/",
    "https://0x7f.1/",
    "https://10.0.0.8/",
    "https://[::1]/",
    "https://[fd00::1]/",
    "https://localhost/",
    "https://printer.local/",
    "https://db.internal/",
    "https://intranet/",
    "https://user:pass@photos.example.com/",
    "ftp://photos.example.com/",
  ])("refuses %s before any request", async (address) => {
    const fetcher = vi.fn();
    const run = workerFetch(fetcher as unknown as typeof fetch)(new URL(address), init());
    await expect(run).rejects.toBeInstanceOf(BlockedUrlError);
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("isPublicName", () => {
  it("accepts names with a public suffix and a trailing dot", () => {
    expect(isPublicName("cdn.example.org")).toBe(true);
    expect(isPublicName("cdn.example.org.")).toBe(true);
  });
});
