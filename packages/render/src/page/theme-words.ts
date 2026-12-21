import {
  type Locale,
  THEME_WORDS_FILE,
  type ThemeFiles,
  type ThemeWords,
  ThemeWordsSchema,
} from "@pagewell/schemas";

// A theme's own fixed texts (ADR 0060): `words.json` maps a plain key to its text per language. On a page they
// join `{{words.*}}` in the page's language, and a theme word wins over Pagewell's word of the same key.

/** The theme's words, `{}` without `words.json`, or the reason the file is refused. */
export function readThemeWords(files: ThemeFiles): { words: ThemeWords } | { error: string } {
  const src = files[THEME_WORDS_FILE];
  if (src === undefined) return { words: {} };
  let json: unknown;
  try {
    json = JSON.parse(src);
  } catch {
    return { error: "Not valid JSON: an object of words, each with its text per language" };
  }
  const parsed = ThemeWordsSchema.safeParse(json);
  if (parsed.success) return { words: parsed.data };
  const issue = parsed.error.issues[0];
  return { error: `${issue?.path.join(".") || "words"}: ${issue?.message}` };
}

/** The words that have a text in this language; a key without one is left out, never shown in another language. */
export const themeWordsIn = (words: ThemeWords, locale: Locale): Record<string, string> =>
  Object.fromEntries(
    Object.entries(words).flatMap(([key, texts]) => {
      const text = texts[locale];
      return text === undefined ? [] : [[key, text]];
    }),
  );
