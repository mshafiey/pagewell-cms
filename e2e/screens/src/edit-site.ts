// A published page to edit, made through the admin API as the signed-in owner (31.10, 31.11).
import { expect, type Page } from "playwright/test";

export type Locale = "en" | "fa";
export const site = (page: Page) => page.frameLocator('iframe[title="Your website"]');
export const panel = (page: Page) => page.getByRole("region", { name: "Change this part" });

export const blockId = (n: number) => `01JC00000000000000000E${String(n).padStart(4, "0")}`;

/** Calls the admin API as the signed-in owner. */
export const api = <T>(page: Page, method: string, path: string, body?: object) =>
  page.evaluate(
    async ({ method: m, path: p, body: b }) => {
      const headers = { "content-type": "application/json" };
      const res = await fetch(`/api/admin/${p}`, {
        method: m,
        headers,
        ...(b && { body: JSON.stringify(b) }),
      });
      if (!res.ok) throw new Error(`${m} ${p}: ${res.status} ${await res.text()}`);
      return res.status === 204 ? null : res.json();
    },
    { method, path, body },
  ) as Promise<T>;

type ListRow = { id: string; type: string; entries: number; texts: { name?: string }[] };

/** One menu list for every editor test: a website has at most 20 lists. */
async function menuList(page: Page): Promise<string> {
  const lists = await api<ListRow[]>(page, "GET", "site-draft/lists");
  const found = lists.find((l) => l.type === "prices" && l.entries >= 2 && l.texts[0]?.name === "Our menu");
  if (found) return found.id;
  const list = blockId(Math.floor(Math.random() * 9000));
  const texts = { en: { name: "Our menu" }, fa: { name: "منوی ما" } };
  const entry = (what: string) => ({
    op: "add_list_entry",
    list,
    texts: { en: { name: what, price: "2 €" } },
  });
  const changes = [{ op: "add_list", id: list, type: "prices", texts }, entry("Espresso"), entry("Cake")];
  const { step } = await api<{ step: string }>(page, "POST", "site-draft/changes", { changes, seen: {} });
  await api(page, "POST", "site-draft/apply", { step });
  return list;
}

/** A published page in every language, with a price list. */
export async function makePage(
  page: Page,
  name: string,
  photo?: string,
  extra: readonly object[] = [],
): Promise<string> {
  await page.goto("/admin/lists");
  const list = await menuList(page);
  const blocks = (heading: string) => [
    {
      id: blockId(1),
      type: "hero",
      data: { heading, cta: { label: "Visit us", href: "/en/" }, ...(photo && { mediaId: photo }) },
    },
    { id: blockId(2), type: "list-prices", data: { listId: list } },
    {
      id: blockId(3),
      type: "cards",
      data: { heading: "Good to know", cards: [{ title: "Dogs", body: "Yes" }, { title: "Cash" }] },
    },
    { id: blockId(4), type: "newsletter", data: { heading: "News" } },
    ...extra,
  ];
  const slug = `edit-${Date.now()}`;
  const made = await api<{ id: string }>(page, "POST", "pages", {
    translations: [
      { locale: "en", title: name, slug, blocks: blocks("Coffee by the water") },
      { locale: "fa", title: name, slug, blocks: blocks("قهوه کنار آب") },
    ],
  });
  await api(page, "POST", `pages/${made.id}/transition`, { to: "published" });
  return made.id;
}

export async function openEditor(page: Page, id: string, locale: Locale) {
  await page.goto(`/admin/edit?page=${id}&lang=${locale}`);
  await expect(site(page).locator("html")).toHaveAttribute("lang", locale);
}

/** A photo in the library, uploaded as the admin does (a PNG it made itself). */
export async function uploadPhoto(page: Page, name: string): Promise<string> {
  return page.evaluate(async (filename) => {
    const canvas = Object.assign(document.createElement("canvas"), { width: 300, height: 200 });
    const ctx = canvas.getContext("2d");
    if (ctx) ctx.fillStyle = "#2563eb";
    ctx?.fillRect(0, 0, 300, 200);
    const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b as Blob), "image/png"));
    const meta = {
      filename,
      mimeType: "image/png",
      size: blob.size,
      width: 300,
      height: 200,
      alt: [{ locale: "en", alt: filename }],
    };
    const res = await fetch(`/api/admin/media?meta=${encodeURIComponent(JSON.stringify(meta))}`, {
      method: "POST",
      body: blob,
    });
    if (!res.ok) throw new Error(`upload: ${res.status} ${await res.text()}`);
    return ((await res.json()) as { id: string }).id;
  }, `${name}.png`);
}
