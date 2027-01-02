import type { Media, Page, PendingReview, Post } from "@pagewell/schemas";

// Lean answers: few tokens, and the status is always there, so the AI sees when a person published
// or sent something for review while it was working.

/** Where visitors read a published item, per language (`urls`). A draft, or an unknown site address, gets nothing. */
export function publicUrls(siteOrigin: string | null, item: Post | Page) {
  if (!siteOrigin || item.status !== "published") return {};
  const home = "isHome" in item && item.isHome;
  const url = (t: { locale: string; slug: string }) =>
    home ? `${siteOrigin}/${t.locale}/` : `${siteOrigin}/${t.locale}/${t.slug}/`;
  return { urls: Object.fromEntries(item.translations.map((t) => [t.locale, url(t)])) };
}

/** A post in a list: no body, no SEO fields. */
export function postListItem(post: Post) {
  return {
    id: post.id,
    status: post.status,
    updatedAt: post.updatedAt,
    publishedAt: post.publishedAt,
    publishAt: post.publishAt,
    featured: post.featured,
    translations: post.translations.map(({ locale, title, slug, summary }) => ({
      locale,
      title,
      slug,
      summary,
    })),
  };
}

/** A page in a list: no blocks, no SEO fields. */
export function pageListItem(page: Page) {
  return {
    id: page.id,
    status: page.status,
    isHome: page.isHome,
    updatedAt: page.updatedAt,
    publishedAt: page.publishedAt,
    translations: page.translations.map(({ locale, title, slug }) => ({ locale, title, slug })),
  };
}

/** A media item for the AI: no storage key, no uploader id. */
export function mediaItem(m: Media & { aiMade: boolean }) {
  const { id, filename, mimeType, alt, size, width, height, createdAt, aiMade } = m;
  return { id, filename, mimeType, alt, size, width, height, createdAt, aiMade };
}

type Kind = "post" | "page" | "proposal";

/** Admin links the AI gives the owner. The editor shows one item; the review view is for waiting ones. */
export const editorUrl = (base: string, kind: Kind, id: string) => `${base}/${kind}s/${id}`;
export const reviewViewUrl = (base: string, kind: Kind, id: string) =>
  `${base}/approvals/review?item=${kind}:${id}`;
export const inboxUrl = (base: string) => `${base}/approvals`;
export const businessUrl = (base: string) => `${base}/business`;

/** The short texts an AI update keeps when left out; "" removes one. */
const CLEARABLE = ["summary", "seoTitle", "seoDescription"];

export const IN_REVIEW_WARNING = "This is waiting for review. The owner now sees the changed version.";
export const NO_REVISION_WARNING =
  "No baseRevision sent: send the updatedAt you read, so a person's edit is never overwritten.";
/** An update with no field the tool knows saves nothing. */
export const NOTHING_SENT_WARNING = "Nothing to change: no field was sent, so nothing was saved.";

/** What an update adds for an item that waits for review or came without a revision. */
export function updateWarnings(item: Post | Page, baseRevision: string | undefined): string[] {
  return [
    ...(item.status === "in_review" ? [IN_REVIEW_WARNING] : []),
    ...(baseRevision === undefined ? [NO_REVISION_WARNING] : []),
  ];
}

/** Where the owner opens an item: the review view while it waits, else the editor. */
export const ownerUrl = (base: string, kind: Kind, item: Post | Page) =>
  item.status === "in_review" ? reviewViewUrl(base, kind, item.id) : editorUrl(base, kind, item.id);

/** Languages the item has that the update did not send, and short texts sent as "" (removed on purpose). */
function languageNotes(item: Post | Page, input: object) {
  const sent = (input as { translations?: { locale: string }[] }).translations;
  const locales: string[] = item.translations.map((t) => t.locale);
  const keptLanguages = sent ? locales.filter((l) => !sent.some((t) => t.locale === l)) : [];
  const cleared = (sent ?? []).flatMap((t) =>
    CLEARABLE.filter((key) => (t as Record<string, unknown>)[key] === "").map((key) => `${t.locale}.${key}`),
  );
  return { ...(keptLanguages.length ? { keptLanguages } : {}), ...(cleared.length ? { cleared } : {}) };
}

/** After a write: what the AI needs for the next call. `updatedAt` is the revision to send back later. */
export function writeAnswer(item: Post | Page, input: object, reviewUrl: string, warnings: string[] = []) {
  const answer = {
    id: item.id,
    status: item.status,
    updatedAt: item.updatedAt,
    changed: Object.keys(input).filter((key) => key !== "id"),
    ...languageNotes(item, input),
    reviewUrl,
  };
  return warnings.length ? { ...answer, warnings } : answer;
}

/** A waiting or sent-back item with the link to give the owner. */
export function pendingItem(base: string, item: PendingReview) {
  if (item.type === "proposal") {
    // A waiting change to a live post or page opens on its own in the review; a tag or category
    // proposal is approved on its card in the approvals list.
    const own =
      item.status === "waiting" && item.id && (item.kind === "post_change" || item.kind === "page_change");
    return { ...item, reviewUrl: own ? reviewViewUrl(base, "proposal", item.id as string) : inboxUrl(base) };
  }
  const reviewUrl =
    item.type === "profile" || !item.id
      ? businessUrl(base)
      : item.status === "waiting"
        ? reviewViewUrl(base, item.type, item.id)
        : editorUrl(base, item.type, item.id);
  return { ...item, reviewUrl };
}
