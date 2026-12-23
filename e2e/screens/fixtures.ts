import { test as base, type Page } from "playwright/test";

export type Locale = "en" | "fa";

/** `contentLocale` comes from the project: the language of the content each test writes and reads. */
export const test = base.extend<{ contentLocale: Locale }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads the names of the fixtures from here.
  baseURL: async ({}, use) => use(process.env.SCREENS_ORIGIN),
  // biome-ignore lint/correctness/noEmptyPattern: as above.
  storageState: async ({}, use) => use(JSON.parse(process.env.SCREENS_STATE ?? "{}")),
  contentLocale: ["en", { option: true }],
});

export { expect } from "playwright/test";

/**
 * Opens an admin route inside the running app (Angular's router follows `popstate`), like a click in the
 * menu. No full reload, so no new `auth/me`, settings and sandbox calls per screen: loops over many screens
 * stay fast and far from the admin rate limit. The first call loads the page.
 */
export async function openInApp(page: Page, route: string): Promise<void> {
  if (!page.url().startsWith("http")) {
    await page.goto(route);
    return;
  }
  await page.evaluate((r) => {
    history.pushState(null, "", r);
    dispatchEvent(new PopStateEvent("popstate", { state: null }));
  }, route);
  await page.waitForURL((url) => url.pathname === route);
}

/** A PNG `width` × `height` drawn by the browser itself (no fixture file to keep in the repo). */
export async function pngOf(page: Page, width: number, height: number): Promise<Buffer> {
  const dataUrl = await page.evaluate(
    ([w, h]) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
      const ctx = canvas.getContext("2d") as CanvasRenderingContext2D;
      ctx.fillStyle = "#3a7";
      ctx.fillRect(0, 0, w, h);
      return canvas.toDataURL("image/png");
    },
    [width, height] as const,
  );
  return Buffer.from(dataUrl.split(",")[1] as string, "base64");
}

/** The open "Are you sure?" dialog (it can sit on top of another dialog). */
export const confirmDialog = (page: Page) => page.getByRole("dialog").last();
