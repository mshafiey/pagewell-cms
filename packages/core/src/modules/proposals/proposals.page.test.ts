import type { BlockEnvelope } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { contentTestDeps, USER } from "../content.test-utils.js";
import { findLivePage } from "../live/live.items.js";
import { createMenu, listMenus } from "../menus/menus.service.js";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { applySiteDraft } from "../site-draft/apply.service.js";
import { changeWebsite } from "../site-draft/website.service.js";
import { approveProposal, saveProposal } from "./proposals.service.js";

// What visitors get (ADR 0008) is read by `findLivePage` (published rows only). A proposed
// change to a live page must not show there until a person applies it (in the site preview), or approves
// an old proposal made before.
const testEnv = async () => {
  const t = await contentTestDeps();
  return { ...t, advance: (ms: number) => t.clock.advance(ms), dispose: () => {} };
};
let env: Awaited<ReturnType<typeof testEnv>>;
const owner: Actor = { type: "user", userId: USER, role: "owner" };
const ai: Actor = { type: "ai", userId: USER, role: "owner", clientId: "c" };
const HERO = "01JC000000000000000000PG01";
const hero = (heading: string): BlockEnvelope => ({ id: HERO, type: "hero", data: { heading } });
const liveHeading = async (slug = "about-us") => {
  const page = await findLivePage(env.deps, "en", slug);
  return JSON.stringify(page?.blocks);
};

beforeAll(async () => {
  env = await testEnv();
}, 30_000);
afterAll(() => env?.dispose());

const livePage = async (heading: string, slug = "about-us") => {
  const page = await createPage(env.deps, owner, {
    translations: [{ locale: "en", title: "About", slug, blocks: [hero(heading)] }],
  });
  await transitionPage(env.deps, owner, page.id, { to: "published" });
  return page;
};

describe("an AI change to a live page", () => {
  it("waits in the site preview, and is live only after a person applies it", async () => {
    const page = await livePage("Since 1990");
    env.advance(1000);
    const { step } = await changeWebsite(env.deps, ai, {
      changes: [
        {
          op: "set_section",
          page: page.id,
          locale: "en",
          section: HERO,
          path: "data.heading",
          value: "Since 1985",
        },
      ],
    });
    expect(await liveHeading()).toContain("Since 1990");
    // The AI cannot apply, also with an owner's role.
    await expect(applySiteDraft(env.deps, ai, step)).rejects.toMatchObject({ code: "forbidden" });
    await applySiteDraft(env.deps, owner, step);
    expect(await liveHeading()).toContain("Since 1985");
  });

  it("an old waiting proposal is still approved", async () => {
    const page = await livePage("Since 1985", "old-about");
    env.advance(1000);
    const translations = [
      { locale: "en" as const, title: "About", slug: "old-about", blocks: [hero("Since 1970")] },
    ];
    const data = { targetId: page.id, base: page.updatedAt, title: "About", input: { translations } };
    const proposal = await saveProposal(env.deps, ai, "page_change", data, { note: "Older." });
    await expect(
      approveProposal(env.deps, ai, proposal.id, { updatedAt: proposal.updatedAt }),
    ).rejects.toMatchObject({ code: "forbidden" });
    env.advance(1000);
    await approveProposal(env.deps, owner, proposal.id, { updatedAt: proposal.updatedAt });
    expect(await liveHeading("old-about")).toContain("Since 1970");
  });
});

describe("an old waiting menu proposal (made by an earlier version)", () => {
  it("is still approved the old way", async () => {
    const page = await livePage("Menu target", "menu-about");
    const link = (label: string) => ({ label, target: { kind: "page" as const, id: page.id }, children: [] });
    const menu = await createMenu(env.deps, owner, { key: "footer", locale: "en", items: [link("Old")] });
    const data = {
      menuId: menu.id,
      key: "footer",
      locale: "en" as const,
      items: [link("New")],
      before: menu.items,
    };
    const proposal = await saveProposal(env.deps, ai, "menu", data, { note: "Older." });
    await approveProposal(env.deps, owner, proposal.id, { updatedAt: proposal.updatedAt });
    const after = (await listMenus(env.deps, owner)).find((m) => m.id === menu.id);
    expect(after?.items.map((i) => i.label)).toEqual(["New"]);
  });
});
