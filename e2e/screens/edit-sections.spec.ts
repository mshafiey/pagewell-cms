// Whole sections in the editor (31.12): add, colour, room, move, hide, copy, replace, remove; each one step of Undo.

import { expect, test } from "./fixtures.ts";
import { blockId, makePage, openEditor, panel, site } from "./src/edit-site.ts";

const section = (n: number) => `[data-r="s:${blockId(n)}"]`;

test("edit-sections: add, move, hide, copy, replace, remove, undo", async ({ page, contentLocale }) => {
  const id = await makePage(page, `Sections ${Date.now()}`);
  await openEditor(page, id, contentLocale);
  const frame = site(page);
  const sections = frame.locator(".pw-b");
  await expect(sections).toHaveCount(4);

  // A click on the newsletter section chooses the whole section. It has no look of its own (32.13): no Colour tab.
  await frame.locator(section(4)).click();
  await expect(panel(page).getByRole("tab", { name: "Colour" })).toHaveCount(0);

  await panel(page).getByRole("tab", { name: "Move" }).click();
  await panel(page).getByRole("button", { name: "Move up" }).click();
  await expect(sections.nth(2)).toHaveAttribute("data-r", `s:${blockId(4)}`);

  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Hide from visitors" }).click();
  await expect(frame.locator(section(4))).toHaveClass(/pw-hid/);
  await panel(page).getByRole("button", { name: "Show to visitors" }).click();
  await panel(page).getByRole("button", { name: "Copy" }).click();
  await expect(sections).toHaveCount(5);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(sections).toHaveCount(4);

  // Another kind takes its place; Remove takes it away; Undo brings it back.
  await frame.locator(section(4)).click();
  await panel(page).getByRole("tab", { name: "Replace" }).click();
  await panel(page).getByRole("button", { name: "Choose another section" }).click();
  const picker = page.getByRole("dialog", { name: "Choose another section" });
  await picker.getByRole("searchbox", { name: "Search sections" }).fill("text and");
  await picker.getByRole("button", { name: /Text and image/ }).click();
  await expect(frame.locator(section(4))).toHaveCount(0);
  await expect(sections).toHaveCount(4);
  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Remove" }).click();
  await expect(sections).toHaveCount(3);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(sections).toHaveCount(4);
});

test("edit-sections: a new section at the top, and a list section asks which list", async ({
  page,
  contentLocale,
}) => {
  const id = await makePage(page, `New ${Date.now()}`);
  await openEditor(page, id, contentLocale);
  const frame = site(page);
  // 31.24 S8: the page always ends with "+ Add section", nothing chosen yet.
  await expect(frame.getByRole("button", { name: "+ Add section" }).last()).toBeVisible();
  // "+ Add section" shows before and after the chosen section.
  await frame.locator('[data-r$="data.heading"]').first().click();
  await frame.getByRole("button", { name: "+ Add section" }).first().click();
  const picker = page.getByRole("dialog", { name: "Add a section" });
  await expect(picker.getByRole("heading", { name: "From your lists" })).toBeVisible();
  await picker.getByRole("searchbox", { name: "Search sections" }).fill("price");
  await picker.getByRole("button", { name: /^Price list/ }).click();
  // With one menu list it is taken at once; with more the picker asks which.
  const which = picker.getByRole("group", { name: "Which list?" });
  await expect.poll(async () => (await which.isVisible()) || (await picker.isHidden())).toBe(true);
  if (await which.isVisible()) {
    await which
      .getByRole("button", { name: /^(Our menu|منوی ما)/ })
      .first()
      .click();
  }
  await expect(frame.locator(".pw-b").first()).toContainText("Espresso");
  await expect(panel(page).getByRole("tab", { name: "List" })).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(frame.locator(".pw-b")).toHaveCount(4);
});
