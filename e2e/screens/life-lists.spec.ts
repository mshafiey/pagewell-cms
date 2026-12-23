// Life cycle of a list (31.6): make, find, change, undo, go live, remove. On phone and computer, with words in
// the test's language. Everything is a change in the test preview; "Apply to website" makes it live.
import { confirmDialog, expect, type Locale, test } from "./fixtures.ts";

const LANGUAGE: Record<Locale, string> = { en: "English", fa: "فارسی" };
const WORDS = {
  en: { list: "Menu", coffee: "Espresso", cake: "Cherry cake", tea: "Green tea" },
  fa: { list: "منو", coffee: "اسپرسو", cake: "کیک گیلاس", tea: "چای سبز" },
};

test("life-lists: make, find, change, undo, apply, remove", async ({ page, contentLocale }) => {
  test.setTimeout(120_000);
  const words = WORDS[contentLocale];
  const name = `${words.list} ${Date.now()}`;
  const language = LANGUAGE[contentLocale];
  const dialog = page.getByRole("dialog");
  const entries = page.getByRole("list", { name: "Entries" });
  const rows = entries.getByRole("listitem");
  const field = (group: string) =>
    dialog.getByRole("group", { name: group, exact: true }).getByLabel(language);
  const saved = async () => {
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toBeHidden();
  };
  const kind = async () =>
    page
      .getByRole("group", { name: "Kind of list" })
      .getByRole("button", { name: /^Price list/ })
      .click();
  const open = () => page.getByRole("button", { name: new RegExp(`^${name} \\d+ entr`) }).click();

  // Make: a list needs a name; then two entries.
  await page.goto("/admin/lists");
  await kind();
  await page.getByRole("button", { name: "New price list" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Give the list a name in at least one language.");
  await field("Name of the list").fill(name);
  await saved();
  await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  await expect(page.getByText("This list is still empty")).toBeVisible();
  for (const [what, price] of [
    [words.coffee, "2.40 €"],
    [words.cake, "4.20 €"],
  ] as const) {
    await page.getByRole("button", { name: "Add price" }).first().click();
    await field("What").fill(what);
    await field("Price").fill(price);
    await saved();
    await expect(entries.getByText(what)).toBeVisible();
  }

  // Find: still there after a reload; the search looks at the words; the other language is named as missing.
  await page.reload();
  await kind();
  await open();
  await expect(rows).toHaveCount(2);
  await expect(rows.first().getByText(/^Missing: /)).toBeVisible();
  await page.getByRole("searchbox", { name: "Search in this list" }).fill(words.cake);
  await expect(rows).toHaveCount(1);
  await page.getByRole("searchbox", { name: "Search in this list" }).fill("");

  // Change, move, copy and hide an entry.
  await rows
    .first()
    .getByRole("button", { name: `Edit ${words.coffee}` })
    .click();
  await field("What").fill("");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toContainText("in at least one language.");
  await field("What").fill(words.tea);
  await saved();
  await expect(rows.first()).toContainText(words.tea);
  await page.getByRole("button", { name: `Move ${words.tea} down` }).click();
  await expect(rows.first()).toContainText(words.cake);
  await page.getByRole("button", { name: `Copy ${words.cake}` }).click();
  await expect(rows).toHaveCount(3);
  await rows
    .last()
    .getByRole("button", { name: `Hide ${words.tea}` })
    .click();
  await expect(rows.last().getByText("Hidden")).toBeVisible();

  // Every button of a row stays on the screen, and nothing scrolls sideways.
  await rows.first().scrollIntoViewIfNeeded();
  await expect(rows.first().getByRole("button", { name: /^Delete / })).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Undo: a deleted entry and a deleted list come back.
  await rows
    .first()
    .getByRole("button", { name: `Delete ${words.cake}` })
    .click();
  await expect(rows).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(3);
  await page.getByRole("button", { name: "Delete list" }).click();
  await confirmDialog(page).getByRole("button", { name: "Delete list" }).click();
  await expect(page.getByRole("heading", { name, exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await open();
  await expect(rows).toHaveCount(3);

  await rows.first().getByRole("button", { name: /^Edit / });
  // The owner's AI can fill it too: a ready request to copy (31.20).
  await page.getByRole("button", { name: "Copy request" }).click();
  await expect(
    page.getByText(/^(Copied\. Paste it into your AI chat\.|Copying is blocked here)/),
  ).toBeVisible();
  // Copy and turn off a list, then everything goes live at once.
  await page.getByRole("button", { name: "Make a copy" }).click();
  await expect(page.getByRole("heading", { name: `${name} 2`, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Turned off. Visitors don’t see it.")).toBeVisible();
  const apply = page.getByRole("button", { name: /^Apply to website/ });
  const goLive = async () => {
    await apply.click();
    await confirmDialog(page).getByRole("button", { name: "Apply now" }).click();
    await expect(apply).toHaveText("Apply to website");
  };
  await goLive();

  // Remove both lists, also from the live website.
  for (const list of [`${name} 2`, name]) {
    // The card says the name and then how it is: "Turned off", "3 entries".
    await page.getByRole("button", { name: new RegExp(`^${list} (Turned|\\d)`) }).click();
    await expect(page.getByRole("heading", { name: list, exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Delete list" }).click();
    await confirmDialog(page).getByRole("button", { name: "Delete list" }).click();
    await expect(page.getByRole("heading", { name: list, exact: true })).toHaveCount(0);
  }
  await goLive();
  await page.reload();
  await kind();
  await expect(page.getByRole("button", { name: new RegExp(`^${name} `) })).toHaveCount(0);
});
