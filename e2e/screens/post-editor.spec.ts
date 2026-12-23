// Post editor (step 10.5): writing column, format bar, side panel (bottom sheet on a phone), Persian in RTL.

import { expect, test } from "./fixtures.ts";
import { writePost } from "./src/editor.ts";

test.beforeEach(({ isMobile, contentLocale }) => {
  test.skip(isMobile || contentLocale !== "en", "desktop-en only (sets its own widths)");
});

test("computer: side panel next to the text, Persian tab writes right to left", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await writePost(page, "en", { title: "Editor check", slug: `editor-${Date.now()}`, body: "Hello" });
  const panel = page.getByRole("complementary", { name: "Post settings" });
  await expect(panel.getByRole("region", { name: "Status" })).toBeVisible();
  await expect(panel.getByRole("heading", { name: /Google preview/ })).toBeVisible();
  await expect(panel.getByText(/› en › editor-/)).toBeVisible();
  const text = page.getByRole("region", { name: "en", exact: true });
  expect((await panel.boundingBox())?.x).toBeGreaterThan((await text.boundingBox())?.x ?? 0);

  await page.getByRole("tab", { name: "فارسی" }).click();
  await expect(page.getByRole("region", { name: "fa", exact: true })).toHaveAttribute("dir", "rtl");
  await expect(panel.getByText(/› fa › …/)).toBeVisible();
});

test("phone: format bar above the tabs, settings open as a bottom sheet", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/admin/posts/new");
  const bar = await page.getByRole("toolbar", { name: "Formatting" }).boundingBox();
  const tabs = await page.getByRole("navigation", { name: "Tabs" }).boundingBox();
  expect((bar?.y ?? 0) + (bar?.height ?? 0)).toBeLessThanOrEqual((tabs?.y ?? 0) + 1);
  await expect(page.getByRole("complementary", { name: "Post settings" })).toBeHidden();

  await page.getByRole("button", { name: "Post settings", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Post settings" });
  await expect(sheet.getByLabel("Web address")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
  ).toBeLessThanOrEqual(0);
  await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: "Post settings", exact: true })).toBeFocused();
});

test("an info box added in the editor is saved with the post (15.5)", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await writePost(page, "en", { title: "Box check", slug: `box-${Date.now()}`, body: "Intro" });
  const form = page.getByRole("region", { name: "en", exact: true });
  const body = form.locator("[contenteditable=true]");
  await body.click();
  await page.keyboard.press("End");
  await form.getByRole("button", { name: "Add Info box" }).click();
  await expect(body.locator('aside[data-part="callout"]')).toBeVisible();
  await page.keyboard.type("Ten minutes and a scale.");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();
  const id = page.url().split("/").pop();
  const saved = await (await page.request.get(`/api/admin/posts/${id}`)).text();
  expect(saved).toContain('"type":"callout"');
  expect(saved).toContain("Ten minutes and a scale.");
});
