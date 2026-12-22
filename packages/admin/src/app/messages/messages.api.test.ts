import { MESSAGE_LIST_MAX } from "@pagewell/schemas";
import { expect, it } from "vitest";
import { LIST_MAX } from "./messages.api";

it("the screen says the list is cut where the server cuts it", () => {
  expect(LIST_MAX).toBe(MESSAGE_LIST_MAX);
});
