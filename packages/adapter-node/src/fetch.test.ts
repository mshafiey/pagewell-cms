import { createServer as createHttpServer, get } from "node:http";
import { createServer as createTcpServer, type LookupFunction } from "node:net";
import { uploadMediaFromUrl } from "@pagewell/core";
import { createTestDeps } from "@pagewell/core/testing";
import { describe, expect, it } from "vitest";
import { guardedFetch, publicOnlyLookup, toResponse } from "./fetch.js";

/** A DNS lookup that answers every name with `addresses`, as `{ all: true }` or as one address. */
function fakeLookup(...addresses: string[]): LookupFunction {
  return (_host, options, callback) => {
    const list = addresses.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
    if (options.all) return (callback as (e: null, a: typeof list) => void)(null, list);
    callback(null, list[0]?.address ?? "", list[0]?.family);
  };
}

function lookupResult(lookup: LookupFunction, all: boolean) {
  return new Promise<{ err: Error | null; address: unknown }>((resolve) => {
    lookup("photos.example.com", { all }, (err, address) => resolve({ err, address }));
  });
}

const init = () => ({ signal: AbortSignal.timeout(2000), headers: { accept: "image/*" } });

describe("publicOnlyLookup", () => {
  it("passes a name that resolves to public addresses only", async () => {
    const result = await lookupResult(publicOnlyLookup(fakeLookup("93.184.215.14", "2606:4700::1")), true);
    expect(result.err).toBeNull();
  });

  it("refuses a name when any of its addresses is private, IPv4 or IPv6", async () => {
    for (const bad of [
      "127.0.0.1",
      "10.0.0.8",
      "169.254.169.254",
      "::1",
      "fd00::1",
      "fe80::1",
      "::ffff:192.168.0.1",
    ]) {
      const all = await lookupResult(publicOnlyLookup(fakeLookup("93.184.215.14", bad)), true);
      expect(all.err?.message, bad).toMatch(/not a public address/);
      const one = await lookupResult(publicOnlyLookup(fakeLookup(bad)), false);
      expect(one.err?.message, bad).toMatch(/not a public address/);
    }
  });
});

describe("guardedFetch", () => {
  it("never connects when the name resolves to this machine", async () => {
    let connections = 0;
    const tcp = createTcpServer((socket) => {
      connections++;
      socket.destroy();
    });
    await new Promise<void>((resolve) => tcp.listen(0, "127.0.0.1", resolve));
    const { port } = tcp.address() as { port: number };
    const fetch = guardedFetch({ lookup: fakeLookup("127.0.0.1") });
    await expect(fetch(new URL(`https://photos.example.com:${port}/a.png`), init())).rejects.toThrow(
      /not a public address/,
    );
    tcp.close();
    expect(connections).toBe(0);
  });

  it("refuses bare private IP numbers and plain http", async () => {
    const fetch = guardedFetch({ lookup: fakeLookup("93.184.215.14") });
    for (const url of [
      "https://127.0.0.1/a",
      "https://[::1]/a",
      "https://[::ffff:10.0.0.1]/a",
      "http://example.com/a",
    ]) {
      await expect(fetch(new URL(url), init()), url).rejects.toThrow(/not a public address/);
    }
  });

  it("checks the address again on every redirect hop", async () => {
    const { deps } = await createTestDeps();
    const guarded = guardedFetch({ lookup: fakeLookup("10.0.0.5") });
    const asked: string[] = [];
    // The first hop answers with a redirect; the next one goes through the real guard.
    const fetch: typeof guarded = async (url, opts) => {
      asked.push(url.hostname);
      if (asked.length === 1) {
        return new Response(null, { status: 302, headers: { location: "https://inside.example.com/x.png" } });
      }
      return guarded(url, opts);
    };
    const owner = { type: "user", userId: "u", role: "owner" } as const;
    await expect(
      uploadMediaFromUrl({ ...deps, fetch }, owner, "https://photos.example.com/a.png"),
    ).rejects.toMatchObject({
      code: "validation",
    });
    expect(asked).toEqual(["photos.example.com", "inside.example.com"]);
  });
});

describe("toResponse", () => {
  it("keeps the status, every header and the streamed body", async () => {
    const http = createHttpServer((_req, res) => {
      res.setHeader("set-cookie", ["a=1", "b=2"]);
      res.writeHead(201, { "content-type": "image/png" });
      res.end("photo bytes");
    });
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", resolve));
    const { port } = http.address() as { port: number };
    const res = await new Promise<Response>((resolve) =>
      get(`http://127.0.0.1:${port}/`, (r) => resolve(toResponse(r))),
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("content-type")).toBe("image/png");
    expect(res.headers.getSetCookie()).toEqual(["a=1", "b=2"]);
    expect(await res.text()).toBe("photo bytes");
    http.close();
  });
});
