// Life cycle of a menu link in the editor (31.16): make, find after a reload, change, move, remove. Not applied.

import { expect, test } from "./fixtures.ts";
import { makePage, openEditor, panel, site } from "./src/edit-site.ts";

const isPhone = (page: import("playwright/test").Page) => (page.viewportSize()?.width ?? 0) < 700;

test("life-menus: make, find, change, move, remove a link", async ({ page, contentLocale }) => {
  test.skip(isPhone(page), "On a phone the menu is folded away; the computer shows every link.");
  await openEditor(page, await makePage(page, `Menu life ${Date.now()}`), contentLocale);
  const top = site(page).locator("nav:visible").first().locator('[data-r^="menu:main."]');
  const count = await top.count();
  const name = `Life link ${Date.now()}`;

  // Make: a link after the first one, then give it words.
  await top.first().click();
  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Add a link after it" }).click();
  await expect(top).toHaveCount(count + 1);
  await panel(page).getByRole("tab", { name: "Words" }).click();
  const words = panel(page).getByRole("textbox", { name: /^Words in / });
  await words.fill(name);
  await words.blur();
  await expect(top.nth(1)).toHaveText(name);

  // Find it after a reload, move it, remove it.
  await page.reload();
  await expect(top.nth(1)).toHaveText(name);
  await top.nth(1).click();
  await panel(page).getByRole("tab", { name: "Move" }).click();
  await panel(page).getByRole("button", { name: "Earlier" }).click();
  await expect(top.first()).toHaveText(name);
  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Remove" }).click();
  await expect(top).toHaveCount(count);
  await expect(top.filter({ hasText: name })).toHaveCount(0);
  for (let i = 0; i < 4; i++) await page.getByRole("button", { name: "Undo" }).click();
  await expect(top).toHaveCount(count);
});
