import { expect, it } from "vitest";
import { deleteMessage } from "./media-delete";

const file = { filename: "cat.webp" };

it("names what shows the file, and says there is no way back", () => {
  expect(deleteMessage(file, ["Spring", "About"])).toBe(
    "Delete cat.webp? It is used in “Spring”, “About”. It will be gone from there too. This cannot be undone.",
  );
  expect(deleteMessage(file, [])).toContain("not used in any post, page or list");
});
