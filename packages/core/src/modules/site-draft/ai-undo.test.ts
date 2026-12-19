import type { PagePart } from "@pagewell/schemas";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { redoSiteChange, undoOwnAiStep } from "./site-draft.service.js";
import { ai, createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let env: SiteEnv;
beforeEach(async () => {
  env = await createSiteEnv();
}, 30_000);
afterEach(() => env?.dispose());

describe("the AI takes back its own last change", () => {
  const rename = (title: string) => [
    { op: "set_page" as const, page: env.about.id, locale: "en" as const, fields: { title } },
  ];
  const title = async () => (await env.read<PagePart>(`page:${env.about.id}`)).translations[0]?.title;

  it("its own newest step only; never a person's step, an older one, or a redo", async () => {
    const person = await env.change(rename("Person"));
    await expect(undoOwnAiStep(env.deps, ai, person.step)).rejects.toMatchObject({ code: "conflict" });
    const older = await env.change(rename("Older"), ai);
    const newer = await env.change(rename("Newer"), ai);
    await expect(undoOwnAiStep(env.deps, ai, older.step)).rejects.toMatchObject({ code: "conflict" });
    await undoOwnAiStep(env.deps, ai, newer.step);
    expect(await title()).toBe("Older");
    await expect(redoSiteChange(env.deps, ai, newer.step)).rejects.toMatchObject({ code: "forbidden" });
    await expect(undoOwnAiStep(env.deps, owner, older.step)).rejects.toMatchObject({ code: "conflict" });
  });
});
