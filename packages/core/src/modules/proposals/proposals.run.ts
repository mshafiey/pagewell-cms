import {
  type Locale,
  MenuProposalDataSchema,
  PageChangeDataSchema,
  PostChangeDataSchema,
  PROPOSAL_DATA,
  type Proposal,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { updateMenu } from "../menus/menus.service.js";
import { updatePage } from "../pages/pages.service.js";
import { updatePost } from "../posts/posts.service.js";
import { getSettings } from "../settings/settings.service.js";
import { createCategory, createTag } from "../taxonomy/taxonomy.service.js";
import { OLD_CHANGE, OLD_MENU, oldOnes } from "./proposals.old.js";

/** A proposal names the new thing in every language of the site, so the owner approves it whole. Gives the main one. */
export async function checkLanguages(
  deps: Deps,
  data: { translations: { locale: string }[] },
): Promise<Locale> {
  const { locales, defaultLocale } = (await getSettings(deps)).settings;
  const sent = new Set(data.translations.map((t) => t.locale));
  const missing = locales.filter((l) => !sent.has(l));
  if (missing.length > 0) {
    throw new AppError(
      "validation",
      `Send a translation for every site language. Missing: ${missing.join(", ")}`,
    );
  }
  return defaultLocale;
}

/** Does what was proposed, with the approving person's rights (each service checks them). The new or changed id. */
export async function runProposal(deps: Deps, actor: Actor, proposal: Proposal): Promise<string> {
  // Checked again: the row may be older than a change to the site's languages or to the menu.
  if (proposal.kind === "post_change" || proposal.kind === "page_change") {
    if ((await oldOnes(deps, actor, [proposal])).size > 0) throw new AppError("conflict", OLD_CHANGE);
    if (proposal.kind === "post_change") {
      const { targetId, base, input } = PostChangeDataSchema.parse(proposal.data);
      if (!input) throw new AppError("internal", "The proposal has no content");
      return (await updatePost(deps, actor, targetId, input, base)).id;
    }
    const { targetId, base, input } = PageChangeDataSchema.parse(proposal.data);
    if (!input) throw new AppError("internal", "The proposal has no content");
    return (await updatePage(deps, actor, targetId, input, base)).id;
  }
  if (proposal.kind === "menu") {
    const data = MenuProposalDataSchema.parse(proposal.data);
    if ((await oldOnes(deps, actor, [proposal])).size > 0) throw new AppError("conflict", OLD_MENU);
    return (await updateMenu(deps, actor, data.menuId, { items: data.items })).id;
  }
  const data = PROPOSAL_DATA[proposal.kind].parse(proposal.data);
  await checkLanguages(deps, data);
  const create = proposal.kind === "category" ? createCategory : createTag;
  return (await create(deps, actor, data)).id;
}
