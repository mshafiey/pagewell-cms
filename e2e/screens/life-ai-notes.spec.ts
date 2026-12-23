// Life cycle of a note for the AI (22.3): write, find, mark done, see it under "Done notes", remove (with a confirm).
import { confirmDialog, expect, test } from "./fixtures.ts";

test("life-ai-notes: write, mark done, find it in the done list, remove", async ({ page, contentLocale }) => {
  const text =
    contentLocale === "fa"
      ? `یکشنبه‌ها ساعت ۱۷ می‌بندیم ${Date.now()}`
      : `Life note ${Date.now()}: we close at 17:00`;
  await page.goto("/admin/business");
  const notes = page.getByRole("region", { name: /Waiting for your AI/ });
  const waiting = notes.getByRole("list", { name: "Notes waiting for your AI" }).getByRole("listitem");
  const done = notes.getByRole("list", { name: "Done notes" }).getByRole("listitem");

  // Make: the button is in the notes box, also while the profile is still empty.
  await notes.getByRole("button", { name: "Write a note" }).click();
  await page.getByRole("dialog").getByRole("textbox").fill(text);
  await page.getByRole("dialog").getByRole("button", { name: "Save note for my AI" }).click();
  const note = waiting.filter({ hasText: text });
  await expect(note).toBeVisible();

  // "Remove" asks first; "Cancel" keeps the note.
  await note.getByRole("button", { name: "Remove" }).click();
  await expect(confirmDialog(page)).toContainText("This cannot be undone.");
  await confirmDialog(page).getByRole("button", { name: "Cancel" }).click();
  await expect(note).toBeVisible();

  // Mark done: it leaves the waiting list and shows under "Done notes", also after a reload.
  await note.getByRole("button", { name: "Mark done" }).click();
  await expect(note).toHaveCount(0);
  await page.reload();
  await expect(note).toHaveCount(0);
  await notes.getByRole("button", { name: "Done notes" }).click();
  const finished = done.filter({ hasText: text });
  await expect(finished).toBeVisible();

  // Remove it for good.
  await finished.getByRole("button", { name: "Remove" }).click();
  await confirmDialog(page).getByRole("button", { name: "Remove" }).click();
  await expect(finished).toHaveCount(0);
});
