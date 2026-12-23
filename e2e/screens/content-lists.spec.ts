// Posts and Pages lists (step 10.4): status tabs with counts, filters, table on a computer, cards on a phone.

import { expect, test } from "./fixtures.ts";
import { writePost } from "./src/editor.ts";

test.beforeEach(({ isMobile, contentLocale }) => {
  test.skip(isMobile || contentLocale !== "en", "desktop-en only (sets its own widths)");
});

const noSideScroll = async (page: import("playwright/test").Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);

// One draft per width (unique slug), so the Drafts tab has a row to show.
const makeDraft = (page: import("playwright/test").Page, slug: string) =>
  writePost(page, "en", { title: `List check ${slug}`, slug, body: "Body" });

for (const width of [390, 1440]) {
  test(`posts list has tabs, filters and rows at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await makeDraft(page, `list-${width}-${Date.now()}`);
    await page.goto("/admin/posts");
    await expect(page.getByRole("heading", { name: "Posts" })).toBeVisible();
    for (const name of ["All", "Drafts", "AI drafts", "Scheduled", "Published", "Trash"]) {
      await expect(page.getByRole("tab", { name: new RegExp(`${name} \\d+$`) })).toBeVisible();
    }
    await expect(page.getByRole("searchbox", { name: "Search titles" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Author" })).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Language" })).toBeVisible();
    await page.getByRole("tab", { name: /Drafts/ }).click();
    const row = page.locator("tbody tr").first(); // newest first: the draft just saved
    await expect(row.getByText("Draft", { exact: true })).toBeVisible();
    await expect(row.getByText("You", { exact: true })).toBeVisible();
    // Phone: each row is a card (block); computer: a normal table row.
    const display = await row.evaluate((el) => getComputedStyle(el).display);
    expect(display).toBe(width === 390 ? "block" : "table-row");
    await noSideScroll(page);
  });
}

// #369: one long word in a title made every card wider than the phone; the panel then cut the values off.
test("post cards fit a 390 px phone with a long title", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  const slug = `long-${Date.now()}`;
  await writePost(page, "en", { title: `T-${"abcdefghij".repeat(7)}`, slug, body: "Body" });
  await page.goto("/admin/posts");
  await page.getByRole("tab", { name: /Drafts/ }).click();
  const updated = page.locator("tbody tr").first().locator('td[data-label="Updated"]');
  await expect(updated).toBeVisible();
  const right = await updated.evaluate((el) => el.getBoundingClientRect().right);
  expect(right).toBeLessThanOrEqual(390);
  await noSideScroll(page);
});
