import { describe, expect, it } from "vitest";
import type { ImagesBinding, ImageTransformer } from "./bindings.js";
import { bindingPictureSizes } from "./pictures.js";

/** An Images binding that records what it was asked and answers with `response`. */
function fakeImages(response: () => Response) {
  const asked: unknown[] = [];
  const step: ImageTransformer = {
    transform(options) {
      asked.push(options);
      return step;
    },
    async output(options) {
      asked.push(options);
      return { response };
    },
  };
  const binding: ImagesBinding = {
    input(stream) {
      asked.push(stream instanceof ReadableStream);
      return step;
    },
  };
  return { binding, asked };
}

describe("bindingPictureSizes", () => {
  it("asks Images for a narrower copy of the same type, never a wider one", async () => {
    const { binding, asked } = fakeImages(() => new Response("small"));
    const copy = await bindingPictureSizes(binding).resize(new ArrayBuffer(8), "image/jpeg", 480);
    expect(new TextDecoder().decode(copy)).toBe("small");
    expect(asked).toEqual([true, { width: 480, fit: "scale-down" }, { format: "image/jpeg", quality: 82 }]);
    const png = fakeImages(() => new Response("small"));
    await bindingPictureSizes(png.binding).resize(new ArrayBuffer(8), "image/png", 480);
    expect(png.asked.at(-1)).toEqual({ format: "image/png" });
  });

  it("fails when Images refuses, and never sends a type Images does not read", async () => {
    const refused = fakeImages(() => new Response("limit", { status: 429 }));
    await expect(
      bindingPictureSizes(refused.binding).resize(new ArrayBuffer(8), "image/png", 480),
    ).rejects.toThrow("Images answered 429");
    const avif = fakeImages(() => new Response("x"));
    await expect(
      bindingPictureSizes(avif.binding).resize(new ArrayBuffer(8), "image/avif", 480),
    ).rejects.toThrow("does not read");
    expect(avif.asked).toEqual([]);
  });
});
