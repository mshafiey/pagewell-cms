// Edit my website (31.10): the page itself is the editor. Phone and computer, in the test's language.
import type { Page } from "playwright/test";
import { expect, test } from "./fixtures.ts";
import { api, blockId, makePage, openEditor, panel, site } from "./src/edit-site.ts";

const title = (page: Page) => panel(page).getByRole("heading");
test("edit: a click names the part, its source and its reach", async ({ page, contentLocale }) => {
  const name = `Coffee ${Date.now()}`;
  // A post list draws nothing on a page (only on the front page): the section that shows nothing yet.
  const empty = { id: blockId(5), type: "latest-posts", data: { count: 3 } };
  await openEditor(page, await makePage(page, name, undefined, [empty]), contentLocale);
  const frame = site(page);
  // Never scripts: the frame shares the admin's origin (ADR 0073).
  await expect(page.locator("iframe")).toHaveAttribute("sandbox", "allow-same-origin");

  // Blue: only on this page. The panel never covers the chosen part.
  const heading = frame.locator('[data-r$="data.heading"]').first();
  await heading.click();
  await expect(title(page)).toHaveText("Main title");
  await expect(panel(page)).toContainText(`Only on “${name}”`);
  await expect
    .poll(async () => {
      const [part, card] = [await heading.boundingBox(), await panel(page).boundingBox()];
      if (!part || !card) return false;
      return part.y + part.height <= card.y || card.y + card.height <= part.y;
    })
    .toBe(true);
  // Phone and computer: each part around it is one tap away by its name (31.24 N4).
  await panel(page).getByRole("button", { name: "Welcome" }).click();
  await expect(title(page)).toHaveText("Welcome");

  // Green: from a list. Orange: on every page. The open panel may cover it: close it first.
  await page.keyboard.press("Escape");
  await frame.getByText("Espresso").click();
  await expect(panel(page)).toContainText("Comes from your content");
  await expect(panel(page).getByRole("link", { name: "Open list" })).toHaveAttribute(
    "href",
    /\/lists\?list=/,
  );

  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("edit: keyboard, languages, screens, undo and redo, see as visitor", async ({ page, contentLocale }) => {
  const id = await makePage(page, `Coffee ${Date.now()}`);
  await openEditor(page, id, contentLocale);
  const frame = site(page);
  const heading = frame.locator('[data-r$="data.heading"]').first();

  // Keyboard: Enter chooses and goes to the panel, Escape goes back to the part.
  await heading.focus();
  await page.keyboard.press("Enter");
  await expect(title(page)).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(panel(page)).toHaveCount(0);
  await expect(heading).toBeFocused();

  // Language and screen; a reload keeps the page and the language.
  const other = contentLocale === "en" ? "fa" : "en";
  await page
    .getByRole("group", { name: "Language" })
    .getByRole("button")
    .and(page.locator(`[lang=${other}]`))
    .click();
  await expect(frame.locator("html")).toHaveAttribute("dir", other === "fa" ? "rtl" : "ltr");
  await expect(page).toHaveURL(new RegExp(`page=${id}&lang=${other}`));
  await page.reload();
  await expect(heading).toHaveText(other === "fa" ? "قهوه کنار آب" : "Coffee by the water");
  const frameWidth = () => page.locator("iframe").evaluate((f) => (f as HTMLIFrameElement).offsetWidth);
  await page.getByRole("button", { name: "Computer" }).click();
  await expect.poll(frameWidth).toBeGreaterThanOrEqual(1040);
  await page.getByRole("button", { name: "Phone" }).click();
  await expect.poll(frameWidth).toBeLessThanOrEqual(408);

  // A change of the test preview (made elsewhere) is undone and brought back here.
  const set = {
    op: "set_section",
    page: id,
    section: blockId(1),
    locale: other,
    path: "data.heading",
    value: "New words",
  };
  const { seen } = await api<{ seen: Record<string, string> }>(
    page,
    "GET",
    `site-draft/preview?page=${id}&locale=${other}`,
  );
  await api(page, "POST", "site-draft/changes", { changes: [set], seen });
  await page.reload();
  await expect(heading).toHaveText("New words");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(heading).not.toHaveText("New words");
  await page.getByRole("button", { name: "Redo" }).click();
  await expect(heading).toHaveText("New words");
  await page.keyboard.press("Control+z");
  await expect(heading).not.toHaveText("New words");

  // As a visitor: nothing to choose, no notes, and links lead to their page.
  await page.getByRole("button", { name: "See as visitor" }).click();
  await expect(frame.locator(".pw-none")).toBeHidden();
  await heading.click();
  await expect(panel(page)).toHaveCount(0);
  await frame.getByRole("link", { name: "Visit us" }).click();
  await expect(page).toHaveURL(/page=front/);
});
