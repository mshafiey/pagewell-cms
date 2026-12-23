import type { Media } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { matchesKind } from "./media-grid";

const file = (mimeType: string) => ({ mimeType }) as Media;

describe("media kind filter", () => {
  it("splits photos from PDFs", () => {
    expect(matchesKind(file("image/png"), "all")).toBe(true);
    expect(matchesKind(file("image/png"), "image")).toBe(true);
    expect(matchesKind(file("image/png"), "pdf")).toBe(false);
    expect(matchesKind(file("application/pdf"), "pdf")).toBe(true);
    expect(matchesKind(file("application/pdf"), "image")).toBe(false);
  });
});
