// Words, photos and links in the editor (31.11): in the panel or on the page, undone, in one language only.

import { expect, test } from "./fixtures.ts";
import { api, makePage, openEditor, panel, site, uploadPhoto } from "./src/edit-site.ts";

test("edit-words: type in the panel and on the page, undo, other language stays", async ({
  page,
  contentLocale,
}) => {
  const id = await makePage(page, `Words ${Date.now()}`);
  await openEditor(page, id, contentLocale);
  const frame = site(page);
  const heading = frame.locator('[data-r$="data.heading"]').first();
  const before = (await heading.textContent()) ?? "";

  await heading.click();
  const words = panel(page).getByRole("textbox", { name: /^Words in / });
  await expect(words).toHaveValue(before);
  await words.fill("Fresh coffee");
  await words.blur();
  await expect(heading).toHaveText("Fresh coffee");
  await expect(page.getByRole("button", { name: "Undo" })).toBeEnabled();

  // Again on the page itself: the second click lets the person type there.
  await heading.click();
  await expect(heading).toHaveAttribute("contenteditable", "plaintext-only");
  await page.keyboard.press("End");
  await page.keyboard.type(" today");
  await page.keyboard.press("Enter");
  await expect(heading).not.toHaveAttribute("contenteditable", "plaintext-only");
  await expect(words).toHaveValue("Fresh coffee today");
  await page.reload();
  await expect(heading).toHaveText("Fresh coffee today");

  // The other language keeps its words.
  const other = contentLocale === "en" ? "fa" : "en";
  const { html } = await api<{ html: string }>(page, "GET", `site-draft/preview?page=${id}&locale=${other}`);
  expect(html).not.toContain("Fresh coffee");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading).toHaveText("Fresh coffee");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading).toHaveText(before);

  // A required text cannot be emptied: the panel says why.
  await heading.click();
  await words.fill("");
  await words.blur();
  await expect(panel(page).getByRole("alert")).toContainText("cannot be empty");
  await expect(heading).toHaveText(before);
});

test("edit-words: a list entry, a photo and a link", async ({ page, contentLocale }) => {
  const name = `pic-${Date.now()}`;
  await page.goto("/admin/photos");
  const [old, fresh] = [await uploadPhoto(page, `${name}-old`), await uploadPhoto(page, `${name}-new`)];
  const id = await makePage(page, `Links ${Date.now()}`, old);
  await openEditor(page, id, contentLocale);
  const frame = site(page);

  // A word of a list entry changes the list, everywhere it is shown.
  await frame.getByText("Espresso").click();
  await panel(page)
    .getByRole("textbox", { name: /^Words in / })
    .fill("Latte");
  await panel(page)
    .getByRole("textbox", { name: /^Words in / })
    .blur();
  await expect(frame.getByText("Latte")).toBeVisible();
  // The list is shared by the other tests: it goes back.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(frame.getByText("Espresso")).toBeVisible();
  await panel(page).getByRole("button", { name: "Close" }).click();

  // The photo: the library says where each one is used; the new one goes in every language.
  await frame.locator(`img[data-r$="data.mediaId"]`).click();
  await panel(page).getByRole("tab", { name: "Photo" }).click();
  await panel(page).getByRole("button", { name: "Choose another photo" }).click();
  const library = page.getByRole("dialog", { name: "My photos" });
  await library.getByRole("searchbox", { name: "Search my photos" }).fill(name);
  await expect(library.getByRole("button", { name: new RegExp(`${name}-old`) })).toContainText("Used on");
  await library.getByRole("radio", { name: "Not used yet" }).click();
  await expect(library.getByRole("button", { name: new RegExp(`${name}-old`) })).toHaveCount(0);
  await library.getByRole("button", { name: new RegExp(`${name}-new`) }).click();
  await expect(frame.locator(`img[data-r$="data.mediaId"]`)).toHaveAttribute(
    "src",
    new RegExp(fresh.slice(-6), "i"),
  );

  // The button leads to another page, in each language to its own address; "Go there" opens it here.
  await frame.locator('[data-r$="data.cta.label"]').click();
  await panel(page).getByRole("tab", { name: "Link" }).click();
  const open = panel(page).getByRole("combobox", { name: "When someone taps it, open" });
  await open.selectOption({ label: "Services" });
  await expect(
    frame.locator('a:has([data-r$="data.cta.label"]), a[data-r$="data.cta.label"]'),
  ).toHaveAttribute("href", new RegExp(`^/${contentLocale}/`));
  await expect(open.locator("option:checked")).toHaveText("Services");
  await panel(page).getByRole("button", { name: "Go there" }).click();
  await expect(page).not.toHaveURL(new RegExp(`page=${id}`));

  // Another website: "https://" is added when it is left out.
  await openEditor(page, id, contentLocale);
  await frame.locator('[data-r$="data.cta.label"]').click();
  await panel(page).getByRole("tab", { name: "Link" }).click();
  // The panel has read the link first, so the new choice is not reset by it.
  await expect(open.locator("option:checked")).toHaveText("Services");
  await open.selectOption({ label: "Another website" });
  await panel(page).getByRole("textbox", { name: "Website address" }).fill("example.com/menu");
  await panel(page).getByRole("textbox", { name: "Website address" }).blur();
  await expect(
    frame.locator('a:has([data-r$="data.cta.label"]), a[data-r$="data.cta.label"]'),
  ).toHaveAttribute("href", "https://example.com/menu");
});
