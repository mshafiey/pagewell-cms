import type { Guide } from "./guide.js";

/**
 * One pack per core site preset: what good writing looks like for that kind of site. A plugin for another
 * kind of business adds its own pack as a guide with an id that starts with "pack-".
 */
const pack = (id: string, title: string, text: string): Guide => ({
  id: `pack-${id}`,
  title,
  when: `The site is a ${title.toLowerCase()}. Read before you write.`,
  text,
});

export const PACKS = {
  company: pack(
    "company",
    "Company",
    `- Clear and helpful. Start with the customer's problem, then how the company helps.
- Concrete facts over big words: what, for whom, how long, what it costs (if the owner shares it).
- No claims you cannot prove ("leading", "number one"), no customer names without the owner's OK.
- Case stories: situation, what was done, the result in the customer's words (only real quotes).
- End with one next step: call, write, book.`,
  ),
  personal: pack(
    "personal",
    "Personal site",
    `- Write as the owner, in the first person, like they talk. Keep their quirks; do not polish them away.
- Personal stories: only what the owner told you. Never add family, health or place details.
- Short posts are fine. A clear thought beats a long one.
- Ask before naming other people.`,
  ),
} as const satisfies Record<string, Guide>;
