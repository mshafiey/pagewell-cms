// Life cycle of a redirect (22.3): make, find, change, remove. A redirect has no trash: the confirm says what goes.
import { confirmDialog, expect, test } from "./fixtures.ts";

test("life-redirects: make, find with the test box, change, delete", async ({ page }) => {
  const from = `/life-old-${Date.now()}`;
  await page.goto("/admin/settings/old-addresses");
  await page.getByLabel("From").fill(from);
  await page.getByLabel("To", { exact: true }).fill("/life-new");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const row = page.locator("tbody tr", { hasText: from });
  await expect(row).toContainText("/life-new");

  // Find: "Test a path" follows it.
  await page.getByLabel("Path", { exact: true }).fill(from);
  await page.getByRole("button", { name: "Test", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Ends at" })).toContainText("/life-new");

  // Change: the row goes into the form; only the target and the type change.
  await row.getByRole("button", { name: `Edit ${from}` }).click();
  await expect(page.getByRole("heading", { name: "Change a redirect" })).toBeVisible();
  await expect(page.getByLabel("From")).toBeDisabled();
  await page.getByLabel("To", { exact: true }).fill("/life-newer");
  await page.getByLabel("Type").selectOption({ label: "302 temporary" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Add a redirect" })).toBeVisible();
  await expect(row).toContainText("/life-newer");
  await expect(row).toContainText("302");
  await page.reload();
  await expect(row).toContainText("/life-newer");

  // Remove, after a confirm.
  await row.getByRole("button", { name: `Delete ${from}` }).click();
  await expect(confirmDialog(page)).toContainText(from);
  await expect(confirmDialog(page)).toContainText(
    "That address stops sending visitors on. This cannot be undone.",
  );
  await confirmDialog(page).getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
});
