import type { MediaUse } from "@pagewell/schemas";
import { expect, it } from "vitest";
import { deleteMessage, useLink } from "./media-delete";

const file = { filename: "cat.webp" };
const use = (kind: MediaUse["kind"], name: string, id: string | null = "1"): MediaUse => ({ kind, id, name });

it("names what shows the file, and says there is no way back", () => {
  expect(deleteMessage(file, [use("post", "Spring"), use("site", "Front page", null)])).toBe(
    "Delete cat.webp? It is used in the post “Spring”, “Front page”. It will be gone from there too. This cannot be undone.",
  );
  expect(deleteMessage(file, [])).toContain("not used in any post, page or list");
});

it("leads to the place that shows the file", () => {
  expect(useLink(use("post", "Spring"))).toEqual({ path: ["/posts", "1"] });
  expect(useLink(use("page", "About"))).toEqual({ path: ["/edit"], query: { page: "1" } });
  expect(useLink(use("list", "Team"))).toEqual({ path: ["/lists"], query: { list: "1" } });
  expect(useLink(use("site", "Front page", null))).toEqual({ path: ["/edit"] });
  expect(useLink(use("item", "blue-vase"))).toBeNull();
});
