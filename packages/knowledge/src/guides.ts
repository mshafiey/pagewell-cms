import { BUSINESS_GUIDE } from "./business-guide.js";
import { CONTENT_GUIDE } from "./content-guide.js";
import { DESIGN_GUIDE } from "./design-guide.js";
import type { Guide } from "./guide.js";
import { composeIntro, INTRO_ID } from "./intro.js";
import { PACKS } from "./packs.js";
import { SEO_REVIEW, WRITE_POST } from "./skills.js";

/** The same rule as the `get_guide` input: lowercase letters and hyphens, at most 40 characters. */
const GUIDE_ID = /^[a-z-]{1,40}$/;

/** The guides core ships, without the intro (the intro is composed from the full list). */
export const CORE_GUIDES: readonly Guide[] = [
  BUSINESS_GUIDE,
  DESIGN_GUIDE,
  CONTENT_GUIDE,
  WRITE_POST,
  SEO_REVIEW,
  ...Object.values(PACKS),
];

/**
 * Every guide the AI can read (`get_guide`), by id: the intro, the core guides and `extra` guides (from
 * plugins, or built elsewhere such as the page-block guide). The intro lists them all. A bad or repeated id
 * throws, so a plugin cannot replace a core guide by accident.
 */
export function buildGuides(extra: readonly Guide[] = []): Readonly<Record<string, Guide>> {
  const list = [...CORE_GUIDES, ...extra];
  const byId: Record<string, Guide> = {};
  for (const guide of list) {
    if (!GUIDE_ID.test(guide.id))
      throw new Error(`Guide id "${guide.id}" must be lowercase letters and hyphens`);
    if (guide.id === INTRO_ID || Object.hasOwn(byId, guide.id))
      throw new Error(`Guide id "${guide.id}" is used twice`);
    byId[guide.id] = guide;
  }
  return { [INTRO_ID]: composeIntro(list), ...byId };
}
