// The life of the look (31.16): change it in the editor, find it after a reload, change it back. Nothing is applied.

import { expect, test } from "./fixtures.ts";
import { makePage, openEditor, panel, site } from "./src/edit-site.ts";

test("life-look: change the shape, find it after a reload, change it back", async ({
  page,
  contentLocale,
}) => {
  await openEditor(page, await makePage(page, `Look ${Date.now()}`), contentLocale);
  const corners = async () => {
    await page.getByRole("button", { name: "Brand and theme" }).click();
  };
  await corners();
  const round = panel(page).getByRole("radio", { name: "Round" });
  const name = (await round.getAttribute("aria-checked")) === "true" ? "Sharp" : "Round";
  const shape = name === "Round" ? /--brand-radius:18px/ : /--brand-radius:0px/;
  // The brand reaches the page as `--brand-*` variables in the page head (32.12f).
  const brand = () =>
    site(page)
      .locator("head")
      .evaluate((h) => /:root\{--brand-[^}]*\}/.exec(h.textContent ?? "")?.[0] ?? "");
  await panel(page).getByRole("radio", { name }).click();
  await expect.poll(brand).toMatch(shape);
  await page.reload();
  await expect.poll(brand).toMatch(shape);
  await corners();
  await expect(panel(page).getByRole("radio", { name })).toHaveAttribute("aria-checked", "true");
  // "Apply" lists what changed, by where visitors see it; "Keep testing" changes nothing (31.16).
  await page.getByRole("button", { name: /^Apply to website/ }).click();
  const ask = page.getByRole("dialog", { name: "Apply these changes to your website?" });
  await expect(ask.getByRole("heading", { name: "On every page" })).toBeVisible();
  await ask.getByRole("button", { name: "Keep testing" }).click();
  await expect(ask).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(panel(page).getByRole("radio", { name })).toHaveAttribute("aria-checked", "false");
});
