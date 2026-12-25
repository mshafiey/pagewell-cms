import { EMBED_SERVICES, PageBlockChangeSchema, SiteChangeSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { buildGuides } from "./guides.js";
import { composeInstructions, PROFILE_FIRST } from "./instructions.js";
import { INTRO_ID, TOOLS_NOTE } from "./intro.js";
import { EMBED_SERVICE_NAMES } from "./limits.js";
import { NAMED_TOOLS } from "./tools.js";
import { composeWelcome } from "./welcome.js";

const facts = {
  siteName: "S",
  siteUrl: "https://s.example",
  profileEmpty: true,
  draftWaiting: true,
  openNotes: 2,
  canDraftProfile: true,
};
const guides = buildGuides();
const texts: [string, string][] = [
  ...Object.values(guides).map((g): [string, string] => [g.id, `${g.title}\n${g.when}\n${g.text}`]),
  ["instructions (empty profile)", composeInstructions(facts)],
  ["instructions (filled profile)", composeInstructions({ ...facts, profileEmpty: false })],
  ["profile first", PROFILE_FIRST],
  ["tools note", TOOLS_NOTE],
  ["welcome", composeWelcome("en", { siteName: "S", state: "interview", waiting: 2, inboxUrl: "u" })],
];
const all = texts.map(([, text]) => text).join("\n");
const SNAKE = /\b[a-z]+(?:_[a-z]+)+\b/g;
const ops = new Set<string>(
  [...PageBlockChangeSchema.options, ...SiteChangeSchema.options].map((o) => o.shape.op.value),
);

describe("knowledge texts", () => {
  it("name exactly the tools in NAMED_TOOLS, plus real change operations", () => {
    const named = new Set(all.match(SNAKE));
    const tools = [...named].filter((name) => !ops.has(name)).sort();
    expect(tools).toEqual([...NAMED_TOOLS].sort());
  });

  it.each(texts)("%s has no business-type words (a plugin brings its own texts)", (_id, text) => {
    expect(text).not.toMatch(/\b(news|tips?|caf[eé]s?|restaurants?|menu items?|allerg\w*|galler(y|ies))\b/i);
  });

  it("send the AI only to guides that exist (the page-block guide comes from the block registry)", () => {
    // A guide is sent to as `read "x"`, `guide "x"`, `id "x"`, or as a quoted word with a hyphen.
    const sent = [...all.matchAll(/(?:read|guide|id) "([a-z-]+)"|"([a-z]+-[a-z-]+)"/g)].map(
      (m) => (m[1] ?? m[2]) as string,
    );
    const known = new Set([...Object.keys(guides), "pages"]);
    expect(sent.length).toBeGreaterThan(3);
    expect(sent.filter((id) => !known.has(id))).toEqual([]);
  });

  it('send the AI to part "profile" for the voice', () => {
    expect(guides["write-post"]?.text).toContain('part "profile"');
    expect(guides[INTRO_ID]?.text).toContain('part "profile"');
  });

  it("name the same embed services as the schemas", () => {
    expect(EMBED_SERVICE_NAMES).toBe(
      Object.values(EMBED_SERVICES)
        .map((s) => s.name)
        .join(", "),
    );
  });
});
