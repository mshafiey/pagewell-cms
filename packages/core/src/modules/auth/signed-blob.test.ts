import { describe, expect, it } from "vitest";
import { readBlob, signBlob } from "./signed-blob.js";

const SECRET = "test-secret-0123456789abcdef0123456789abcdef";

describe("signed blobs", () => {
  it("read back what was signed for the same purpose", async () => {
    const blob = await signBlob(SECRET, "ticket", { u: "user-1", text: "سلام" });
    expect(await readBlob(SECRET, "ticket", blob)).toEqual({ u: "user-1", text: "سلام" });
  });

  it("refuse another purpose, another secret, a changed payload and extra parts", async () => {
    const blob = await signBlob(SECRET, "ticket", { u: "user-1" });
    const [payload, signature] = blob.split(".") as [string, string];
    expect(await readBlob(SECRET, "other", blob)).toBeNull();
    expect(await readBlob(`${SECRET}x`, "ticket", blob)).toBeNull();
    expect(await readBlob(SECRET, "ticket", `${payload}x.${signature}`)).toBeNull();
    expect(await readBlob(SECRET, "ticket", `${blob}.x`)).toBeNull();
  });
});
