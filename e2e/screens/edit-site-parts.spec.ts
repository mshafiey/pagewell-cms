// Menu links and "Your website" in the editor (31.14). The test preview is shared: every change is undone.

import { expect, test } from "./fixtures.ts";
import { makePage, openEditor, panel, site } from "./src/edit-site.ts";

const isPhone = (page: import("playwright/test").Page) => (page.viewportSize()?.width ?? 0) < 700;

test("edit-site-parts: a menu link is added, moved and removed", async ({ page, contentLocale }) => {
  test.skip(isPhone(page), "On a phone the menu is folded away; the computer shows every link.");
  await openEditor(page, await makePage(page, `Menu ${Date.now()}`), contentLocale);
  const top = site(page).locator("nav:visible").first().locator('[data-r^="menu:main."]');
  const count = await top.count();
  await top.nth(1).click();
  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Add a link after it" }).click();
  await expect(top).toHaveCount(count + 1);
  await panel(page).getByRole("tab", { name: "Move" }).click();
  await panel(page).getByRole("button", { name: "Earlier" }).click();
  await panel(page).getByRole("tab", { name: "More" }).click();
  await panel(page).getByRole("button", { name: "Remove" }).click();
  await expect(top).toHaveCount(count);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Undo" }).click();
  await expect(top).toHaveCount(count);
});

test("edit-site-parts: Your website makes and opens a page, and says what to check", async ({
  page,
  contentLocale,
}) => {
  await openEditor(page, await makePage(page, `Site ${Date.now()}`), contentLocale);
  await page.getByRole("button", { name: "Pages" }).click();
  await page.getByRole("menuitem", { name: /Your website/ }).click();
  await expect(panel(page).getByRole("heading", { name: "Your website" })).toBeVisible();
  await panel(page).getByRole("tab", { name: "Check" }).click();
  await expect(panel(page).getByText("No menu link opens this page.").first()).toBeVisible();
  await panel(page).getByRole("tab", { name: "Content" }).click();
  await expect(
    panel(page)
      .getByRole("link", { name: /Our menu|منوی ما/ })
      .first(),
  ).toBeVisible();
  await panel(page).getByRole("tab", { name: "Pages" }).click();
  await panel(page).getByRole("button", { name: "New page" }).click();
  await expect(page).toHaveURL(/page=[0-9A-Z]{26}/);
  await expect(page.getByRole("button", { name: "Pages" })).toContainText(/New page|صفحه تازه/);
  // 31.17: it comes with a text section to fill, a photo place to tap, and a link in the menu.
  await expect(page.getByText("Page added, and linked in your menu.")).toBeVisible();
  await expect(site(page).locator(".pw-noph").first()).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: "Undo" })).toBeVisible();
});

test("edit-site-parts: a new page's first title names its link; removing the link empties every language (31.24)", async ({
  page,
  contentLocale,
}) => {
  test.skip(isPhone(page), "On a phone the menu is folded away; the computer shows every link.");
  await openEditor(page, await makePage(page, `Named ${Date.now()}`), contentLocale);
  await page.getByRole("button", { name: "Pages" }).click();
  await page.getByRole("menuitem", { name: /Your website/ }).click();
  await panel(page).getByRole("button", { name: "New page" }).click();
  await expect(page.getByText("Page added, and linked in your menu.")).toBeVisible();
  const name = `Cakes ${Date.now()}`;
  await site(page).locator('[data-r^="page:"][data-r$=".title"]').first().click();
  const words = panel(page).getByRole("textbox", { name: /^Words in / });
  await words.fill(name);
  await words.blur();
  // S6: the menu link follows the first title, and so does the address.
  const top = site(page).locator("nav:visible").first().locator('[data-r^="menu:main."]');
  await expect(top.filter({ hasText: name })).toHaveCount(1);
  await expect(top.filter({ hasText: name })).toHaveAttribute("href", /cakes-\d+\/$/);
  // M2: removing it takes the new page's link out of the other language's menu too.
  await top.filter({ hasText: name }).click();
  await panel(page).getByRole("tab", { name: "More" }).click();
  await expect(panel(page)).toContainText("every language");
  await panel(page).getByRole("button", { name: "Remove" }).click();
  await expect(top.filter({ hasText: name })).toHaveCount(0);
  const other = contentLocale === "en" ? "fa" : "en";
  await page.getByRole("group", { name: "Language" }).locator(`[lang="${other}"]`).click();
  await expect(site(page).locator(`html[lang="${other}"]`)).toBeAttached();
  const links = site(page).locator("nav:visible").first().locator('[data-r^="menu:main."]');
  await expect(links.filter({ hasText: /New page|صفحه تازه/ })).toHaveCount(0);
  for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Undo" }).click();
});
