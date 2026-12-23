// Life cycle of a post (22.1): make, find, change, trash, see it in Trash, restore, trash again, delete forever (22.6). By clicks only.

import { confirmDialog, expect, test } from "./fixtures.ts";
import { writePost } from "./src/editor.ts";

const LANGUAGE = { en: "English", fa: "فارسی" } as const;

test("life-posts: make, find, change, trash, restore, trash again", async ({ page, contentLocale }) => {
  const stamp = Date.now();
  const title = contentLocale === "fa" ? `نوشته چرخه ${stamp}` : `Life post ${stamp}`;
  await writePost(page, contentLocale, { title, slug: `life-post-${stamp}`, body: "First text" });
  // On a phone "Move to trash" sits in the settings sheet.
  const settings = page.getByRole("button", { name: "Post settings", exact: true });

  // Find by search, then change.
  await page.goto("/admin/posts");
  const search = page.getByRole("searchbox", { name: "Search titles and summaries" });
  // The list follows the typing: no Enter needed (22.12).
  await search.fill(title);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("link", { name: title }).click();
  const changed = `${title} changed`;
  await page.getByRole("tab", { name: LANGUAGE[contentLocale] }).click();
  await page.getByRole("region", { name: contentLocale, exact: true }).getByLabel("Title").fill(changed);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  // Trash from the list row, with a confirm that says how long the way back stays open.
  await page.goto("/admin/posts");
  const row = page.locator("tbody tr", { hasText: changed });
  await row.getByRole("button", { name: "Move to trash" }).click();
  await expect(confirmDialog(page)).toContainText("You can bring it back from the Trash tab for 30 days.");
  await confirmDialog(page).getByRole("button", { name: "Move to trash" }).click();
  await expect(row).toBeHidden();

  // It is in Trash, does not open as a live post, and comes back.
  await page.getByRole("tab", { name: /^Trash/ }).click();
  await expect(row).toBeVisible();
  await expect(row.getByRole("link")).toHaveCount(0);
  await row.getByRole("button", { name: "Restore" }).click();
  await expect(row).toBeHidden();
  await page.getByRole("tab", { name: /^All/ }).click();
  await row.getByRole("link", { name: changed }).click();

  // Trash again from the editor, this time while it is live.
  await page.getByRole("button", { name: "Publish" }).click();
  await expect(page.getByRole("button", { name: "Unpublish" })).toBeVisible();
  // Live now: saving changes the site, so the button no longer says "draft" (22.12).
  await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  const id = page.url().split("/").pop();
  if (await settings.isVisible()) await settings.click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(confirmDialog(page)).toContainText("is live. It comes off your site");
  await confirmDialog(page).getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/posts$/);
  await page.getByRole("tab", { name: /^Trash/ }).click();
  await expect(row).toBeVisible();

  // Opened by its address, a trashed post says so and offers only "Restore".
  await page.goto(`/admin/posts/${id}`);
  await expect(page.getByRole("region", { name: "In the trash" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Publish" })).toHaveCount(0);

  // The end (22.6): "Delete forever" in the Trash tab, with a confirm that says there is no way back.
  await page.goto("/admin/posts");
  await page.getByRole("tab", { name: /^Trash/ }).click();
  await expect(page.getByText("The trash keeps things for 30 days")).toBeVisible();
  await row.getByRole("button", { name: "Delete forever" }).click();
  await expect(confirmDialog(page)).toContainText("This cannot be undone");
  await confirmDialog(page).getByRole("button", { name: "Delete forever" }).click();
  await expect(page.getByText("gone for good")).toBeVisible();
  await expect(row).toHaveCount(0);
  await page.goto(`/admin/posts/${id}`);
  await expect(page.getByRole("region", { name: "In the trash" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save draft" })).toHaveCount(0);
});

test("a title alone is enough: the web address is made from it, also in Persian (22.10)", async ({
  page,
  contentLocale,
}) => {
  const stamp = Date.now();
  const title = contentLocale === "fa" ? `نوشته بی نشانی ${stamp}` : `No address ${stamp}`;
  const address = contentLocale === "fa" ? `نوشته-بی-نشانی-${stamp}` : `no-address-${stamp}`;
  await page.goto("/admin/posts/new");
  await page.getByRole("tab", { name: contentLocale === "fa" ? "فارسی" : "English" }).click();
  const form = page.getByRole("region", { name: contentLocale, exact: true });
  await form.getByLabel("Title").fill(title);
  await form.locator("[contenteditable=true]").fill("Text");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/posts\/[0-9A-Z]{26}$/);
  // After the first save the editor stays on the language the owner wrote in (22.11).
  await expect(page.getByRole("tab", { name: contentLocale === "fa" ? "فارسی" : "English" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(form.getByLabel("Title")).toHaveValue(title);
  const id = page.url().split("/").pop();
  const post = await (await page.request.get(`/api/admin/posts/${id}`)).json();
  expect(post.translations.map((t: { slug: string }) => t.slug)).toEqual([address]);
});
