// Life cycle of a category and a tag (22.5): make, find, change, remove. By clicks only. The screen has no undo:
// a deleted category or tag is gone (the confirm asks first), so "Cancel" in the confirm is the only way back.
import type { Page } from "playwright/test";
import { confirmDialog, expect, test } from "./fixtures.ts";

const english = (page: Page) => page.getByRole("group", { name: "English" });
const persian = (page: Page) => page.getByRole("group", { name: "فارسی" });

test("life-taxonomy: a category is made, found, changed and deleted", async ({ page, contentLocale }) => {
  const stamp = Date.now();
  const name = `Life category ${stamp}`;
  const faName = `دسته چرخه ${stamp}`;
  await page.goto("/admin/settings/categories");
  const cats = page.getByRole("region", { name: /^Categories/ });
  const row = cats.getByRole("listitem").filter({ hasText: name });

  // Make: the web address writes itself from the name, in English and in Persian (22.10).
  await cats.getByRole("button", { name: "New category" }).click();
  await english(page).getByLabel("Name").fill(name);
  await expect(english(page).getByLabel("Web address")).toHaveValue(`life-category-${stamp}`);
  if (contentLocale === "fa") {
    await persian(page).getByLabel("Name").fill(faName);
    await expect(persian(page).getByLabel("Web address")).toHaveValue(`دسته-چرخه-${stamp}`);
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row).toBeVisible();

  // Find: the search box keeps only the rows that match; it is still there after a reload.
  await page.reload();
  await cats.getByRole("searchbox", { name: "Search categories" }).fill(String(stamp));
  await expect(cats.getByRole("listitem")).toHaveCount(1);
  await expect(row).toBeVisible();
  if (contentLocale === "fa") {
    // The Persian name finds it too (22.11).
    await cats.getByRole("searchbox", { name: "Search categories" }).fill(faName);
    await expect(row).toBeVisible();
  }

  // Change: a new name.
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit category" })).toBeVisible();
  if (contentLocale === "fa") await expect(persian(page).getByLabel("Name")).toHaveValue(faName);
  const changed = `${name} changed`;
  await english(page).getByLabel("Name").fill(changed);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Edit category" })).toHaveCount(0);
  const changedRow = cats.getByRole("listitem").filter({ hasText: changed });
  await expect(changedRow).toBeVisible();

  // Remove: "Cancel" keeps it, "Delete" removes it for good.
  await changedRow.getByRole("button", { name: "Delete" }).click();
  await expect(confirmDialog(page)).toContainText(changed);
  await expect(confirmDialog(page)).toContainText(
    "Its posts stay, without a category. This cannot be undone.",
  );
  await confirmDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(changedRow).toBeVisible();
  await changedRow.getByRole("button", { name: "Delete" }).click();
  await confirmDialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(changedRow).toHaveCount(0);
  await page.reload();
  await expect(cats.getByRole("heading", { name: /^Categories/ })).toBeVisible();
  await expect(changedRow).toHaveCount(0);
});

test("life-taxonomy: a tag is made, found, changed and deleted", async ({ page, contentLocale }) => {
  const stamp = Date.now();
  const name = `Life tag ${stamp}`;
  await page.goto("/admin/settings/categories");
  const tags = page.getByRole("region", { name: "Tags" });
  const row = tags.getByRole("listitem").filter({ hasText: name });

  await tags.getByRole("button", { name: "New tag" }).click();
  await english(page).getByLabel("Name").fill(name);
  if (contentLocale === "fa") {
    await persian(page).getByLabel("Name").fill(`برچسب چرخه ${stamp}`);
    await expect(persian(page).getByLabel("Web address")).toHaveValue(`برچسب-چرخه-${stamp}`);
  }
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(row).toBeVisible();

  // Find: tags have no search box; the tag is in the list, also after a reload.
  await page.reload();
  await expect(row).toBeVisible();

  const changed = `${name} changed`;
  await row.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("heading", { name: "Edit tag" })).toBeVisible();
  await english(page).getByLabel("Name").fill(changed);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const changedRow = tags.getByRole("listitem").filter({ hasText: changed });
  await expect(changedRow).toBeVisible();

  await changedRow.getByRole("button", { name: "Delete" }).click();
  await expect(confirmDialog(page)).toContainText(changed);
  await expect(confirmDialog(page)).toContainText("Its posts stay, without this tag. This cannot be undone.");
  await confirmDialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(changedRow).toHaveCount(0);
});
