// 31.24 S9: the page and language the editor showed last, so coming back from Lists (or any other screen) opens the
// same page, not the front page. Kept for this browser tab only.

const KEY = "pw-edit-place";

export interface EditPlace {
  page: string;
  lang: string;
}

export function lastEditPlace(): EditPlace | null {
  try {
    const place = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Partial<EditPlace> | null;
    return typeof place?.page === "string" && typeof place.lang === "string"
      ? { page: place.page, lang: place.lang }
      : null;
  } catch {
    return null;
  }
}

export function rememberEditPlace(place: EditPlace): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(place));
  } catch {
    // A browser that keeps nothing opens the front page next time; nothing else depends on it.
  }
}

/** Where the editor opens: the address asks first, then the last place, then the front page in the main language. */
export function editStart(
  query: { get(name: string): string | null },
  locales: readonly string[],
): { page: string; lang: string | undefined } {
  const last = query.get("page") ? null : lastEditPlace();
  const lang = query.get("lang") ?? last?.lang;
  return { page: query.get("page") ?? last?.page ?? "front", lang: locales.find((l) => l === lang) };
}
