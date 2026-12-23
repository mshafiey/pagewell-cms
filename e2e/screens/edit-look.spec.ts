// Colours, letters and corners of the whole website in the editor (31.13), one Brand tab (32.9a); each one step of Undo.

import { expect, test } from "./fixtures.ts";
import { makePage, openEditor, panel, site } from "./src/edit-site.ts";

test("edit-look: a colour set light and dark, own colour, letters, corners, undo", async ({
  page,
  contentLocale,
}) => {
  await openEditor(page, await makePage(page, `Look ${Date.now()}`), contentLocale);
  // The brand reaches the page as `--brand-*` variables in the page head (32.12f: drawn by the starter theme).
  const brand = () =>
    site(page)
      .locator("head")
      .evaluate((h) => /:root\{--brand-[^}]*\}/.exec(h.textContent ?? "")?.[0] ?? "");
  const before = (await brand()) ?? "";

  // On a computer the button shows its words next to the icon.
  if ((page.viewportSize()?.width ?? 0) >= 700)
    await expect(page.getByRole("button", { name: "Brand and theme" }).getByText("Brand")).toBeVisible();
  await page.getByRole("button", { name: "Brand and theme" }).click();
  await expect(panel(page).getByRole("heading", { name: "Brand and theme" })).toBeVisible();
  const sets = panel(page).getByRole("group", { name: "Colour sets" });
  await sets.getByRole("button", { name: "Sea" }).click();
  await expect.poll(brand).toMatch(/--brand-background:#e6f3f9/);
  await panel(page).getByRole("radio", { name: "Dark" }).click();
  await expect.poll(brand).toMatch(/--brand-background:#0d2130/);
  await expect(sets.getByRole("button", { name: "Sea" })).toHaveAttribute("aria-pressed", "true");

  // An own page colour: the text colour follows so it can be read.
  await panel(page)
    .getByLabel("Page")
    .evaluate((el: HTMLInputElement) => {
      el.value = "#fff3cc";
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
  await expect.poll(brand).toMatch(/--brand-background:#fff3cc;--brand-ink:#17161f/);

  await panel(page)
    .getByRole("button", { name: /^Classic/ })
    .click();
  await expect.poll(brand).toMatch(/--brand-font-heading:'(Playfair Display|Noto Naskh Arabic)'/);
  // The other shape than the site has now, so it is a change (and one step of Undo).
  const round =
    (await panel(page).getByRole("radio", { name: "Round" }).getAttribute("aria-checked")) === "true";
  await panel(page)
    .getByRole("radio", { name: round ? "Sharp" : "Round" })
    .click();
  await expect.poll(brand).toMatch(round ? /--brand-radius:0px/ : /--brand-radius:18px/);

  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(brand).toBe(before);
});
