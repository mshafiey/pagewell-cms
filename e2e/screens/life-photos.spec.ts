// Life cycle of a photo (22.1): upload, find, change the alt text, delete (no trash for photos), gone.
import { confirmDialog, expect, pngOf, test } from "./fixtures.ts";

test("life-photos: upload, find, change alt text, delete, gone from the library", async ({ page }) => {
  const name = `life-${Date.now()}`;
  await page.goto("/admin/photos");
  const png = await pngOf(page, 600, 400);
  await page.getByRole("button", { name: "Upload", exact: true }).click();
  const upload = page.getByRole("dialog");
  await upload.getByLabel("File").setInputFiles({ name: `${name}.png`, mimeType: "image/png", buffer: png });
  // Only the main language's description is required (22.11): without it the upload says what is missing.
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload.getByText("Describe the photo in a few words.")).toBeVisible();
  await upload.getByLabel("Describe the photo (English)").fill("A green box");
  await upload.getByRole("button", { name: "Upload" }).click();
  await expect(upload).toBeHidden();

  // Find by search, then change the alt text.
  await page.getByRole("searchbox", { name: "Search media" }).fill(name);
  const tile = page.getByRole("button", { name: new RegExp(name) });
  await tile.click();
  const edit = page.getByRole("dialog").first();
  await edit.getByLabel("Describe the photo (English)").fill("A green box, changed");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole("img", { name: "A green box, changed" })).toBeVisible();

  // Delete: the confirm says where it is used and that there is no way back.
  await tile.click();
  await edit.getByRole("button", { name: "Delete" }).click();
  await expect(confirmDialog(page)).toContainText(
    "It is not used in any post, page or list. This cannot be undone.",
  );
  await confirmDialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(tile).toHaveCount(0);
  await page.reload();
  await page.getByRole("searchbox", { name: "Search media" }).fill(name);
  await expect(tile).toHaveCount(0);
});
