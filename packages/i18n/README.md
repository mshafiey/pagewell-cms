# @pagewell/i18n

Languages for Pagewell: the locale registry, text normalization, URL slugs and dates.
Pure functions, no dependencies. Runs on Node, Workers and in the browser.

```ts
import { formatDate, normalizeText, slugify } from "@pagewell/i18n";

slugify("Crème Brûlée: The Recipe!", "en"); // "creme-brulee-the-recipe"
normalizeText("كتابي", "fa"); // "کتابی" (Arabic look-alike letters become Persian)
formatDate("2026-03-21T10:00:00Z", "fa"); // "۱ فروردین ۱۴۰۵" (Jalali calendar)
```

## Exports (`.`)

| Export                                  | What it does                                                                                                                          |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `LOCALES`, `Locale`, `LocaleInfo`       | The supported locales and their data: name, direction, `Intl` tag (with calendar), digits, font hint, quote marks, Open Graph name    |
| `isLocale(value)`                       | Type guard for a locale code                                                                                                          |
| `dirOf(locale)`                         | `"ltr"` or `"rtl"`                                                                                                                    |
| `quote(text, locale)`                   | The text in the language's own quote marks                                                                                            |
| `normalizeText(text, locale, options?)` | Canonical form for stored and searched text: NFC, Persian letters instead of Arabic look-alikes, one digit style, trimmed; keeps ZWNJ |
| `localeOfText(text)`                    | Best-guess locale for text with no locale (a search box), used only for normalizing                                                   |
| `slugify(text, locale)`                 | URL slug: lowercase letters of any script, Latin digits, single hyphens; `""` when nothing is left                                    |
| `SLUG_MAX_LENGTH`                       | Longest slug, in UTF-16 units                                                                                                         |
| `formatDate(iso, locale, options?)`     | Long date in the locale's calendar; UTC unless `timeZone` is given                                                                    |
| `formatNumber(n, locale, options?)`     | Number in the locale's digits and separators                                                                                          |

## Rules

- Code never names a language code; it reads locale data from here (ADR 0010).
- Adding a language is one `LOCALES` entry plus tests. The list must match `LocaleSchema`
  in `@pagewell/schemas`; a test there checks it (no runtime dependency on purpose).
