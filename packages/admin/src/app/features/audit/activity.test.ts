import { expect, test } from "vitest";
import { activityWords } from "./activity";

test("an entry of the activity log reads as plain words", () => {
  expect(activityWords("page.update").text).toBe("Page changed");
  expect(activityWords("site_draft.apply").text).toBe("Website preview made live");
});

test("an action without words here still reads well", () => {
  expect(activityWords("api_key.set_limit")).toEqual({
    icon: "clock",
    tint: "grey",
    text: "Api key set limit",
  });
});
