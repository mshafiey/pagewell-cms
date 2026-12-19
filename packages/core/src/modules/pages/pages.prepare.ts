import { normalizeText } from "@pagewell/i18n";
import type { CreatePageInput } from "@pagewell/schemas";
import { parseBlocks } from "../../blocks/registry.js";
import { AppError, type FieldErrors } from "../../errors.js";

type Translations = CreatePageInput["translations"];

/**
 * Every bad block in every translation at once, keyed `translations.<locale>.blocks.<i>.<path>`; each message
 * ends with the block's type and id, so the AI finds it without counting.
 */
function parseAll(translations: Translations, strict: boolean) {
  const fields: FieldErrors = {};
  const blocks = translations.map((t) => {
    const res = parseBlocks(t.blocks, { strict });
    if (res.ok) return res.blocks;
    for (const issue of res.issues) {
      const key = [`translations.${t.locale}.blocks.${issue.index}`, issue.path].filter(Boolean).join(".");
      fields[key] = [...(fields[key] ?? []), `${issue.message} (block ${issue.block})`];
    }
    return [];
  });
  const count = Object.keys(fields).length;
  if (count) throw new AppError("validation", `${count} block field(s) are not valid, see the list`, fields);
  return blocks;
}

/**
 * Normalizes titles and checks every block against the registry. `strict` (the AI): fields a block
 * does not know are refused instead of dropped.
 */
export function prepareTranslations(translations: Translations, strict = false) {
  const blocks = parseAll(translations, strict);
  return translations.map((t, i) => {
    const optional = (v: string | undefined) => (v === undefined ? undefined : normalizeText(v, t.locale));
    return {
      ...t,
      title: normalizeText(t.title, t.locale),
      seoTitle: optional(t.seoTitle),
      seoDescription: optional(t.seoDescription),
      blocks: blocks[i] ?? [],
    };
  });
}
