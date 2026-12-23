// Life cycle of a page in the editor (31.16): make, find after a reload, change, remove, bring back. Not applied.

import { expect, test } from "./fixtures.ts";
import { makePage, openEditor, panel, site } from "./src/edit-site.ts";

const NEW_PAGE = { en: "New page", fa: "صفحه تازه" } as const;

test("life-pages: make, find, change, remove, undo", async ({ page, contentLocale }) => {
  const first = await makePage(page, `Life ${Date.now()}`);
  await openEditor(page, first, contentLocale);
  const yourWebsite = async () => {
    await page.getByRole("button", { name: "Pages" }).click();
    await page.getByRole("menuitem", { name: /Your website/ }).click();
  };
  await yourWebsite();
  await panel(page).getByRole("button", { name: "New page" }).click();
  await expect(page).not.toHaveURL(new RegExp(first));
  await expect(page).toHaveURL(/page=[0-9A-Z]{26}/);
  const id = new URL(page.url()).searchParams.get("page") ?? "";

  // Found again after a reload: the page list follows the test preview.
  await page.reload();
  await expect(page.getByRole("button", { name: "Pages" })).toContainText(NEW_PAGE[contentLocale]);
  await yourWebsite();
  await expect(panel(page).getByRole("button", { name: `Remove ${NEW_PAGE[contentLocale]}` })).toHaveCount(1);
  await page.keyboard.press("Escape");

  // Change its name on the page itself.
  const name = `Life page ${Date.now()}`;
  await site(page).locator(`[data-r="page:${id}.title"]`).first().click();
  const words = panel(page).getByRole("textbox", { name: /^Words in / });
  await words.fill(name);
  await words.blur();
  await expect(page.getByRole("button", { name: "Pages" })).toContainText(name);

  // Remove it (asked first), then bring it back with Undo.
  await yourWebsite();
  await panel(page)
    .getByRole("button", { name: `Remove ${name}` })
    .click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Pages" }).click();
  await expect(page.getByRole("menuitem", { name })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.getByRole("button", { name: "Pages" }).click();
  await expect(page.getByRole("menuitem", { name })).toHaveCount(1);
  await page.keyboard.press("Escape");
  for (let i = 0; i < 2; i++) await page.getByRole("button", { name: "Undo" }).click();
});
