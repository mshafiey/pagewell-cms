import { expect, type Page } from "playwright/test";

type Locale = "en" | "fa";
const LANGUAGE: Record<Locale, string> = { en: "English", fa: "فارسی" };

/** Writes a new post in the admin editor and saves it as a draft. On a phone the web address sits in the settings sheet. */
export async function writePost(
  page: Page,
  locale: Locale,
  post: { title: string; slug: string; body: string },
) {
  await page.goto("/admin/posts/new");
  await page.getByRole("tab", { name: LANGUAGE[locale] }).click();
  const form = page.getByRole("region", { name: locale, exact: true });
  await form.getByLabel("Title").fill(post.title);
  await form.locator("[contenteditable=true]").fill(post.body);
  const settings = page.getByRole("button", { name: "Post settings", exact: true });
  const phone = await settings.isVisible();
  if (phone) await settings.click();
  await page.getByLabel("Web address").fill(post.slug);
  if (phone) await page.getByRole("button", { name: "Done" }).click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/posts\/[0-9A-Z]{26}$/);
}
