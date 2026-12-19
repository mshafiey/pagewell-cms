import { type Actor, AppError, type Deps, loadAiFacts } from "@pagewell/core";
import { PROFILE_FIRST } from "@pagewell/knowledge";

/**
 * While Business and voice is empty and no profile draft waits, a new post or page is refused once, so the
 * AI offers the interview first. The owner may skip (`skipProfile: true`); nothing is stored. An AI that
 * cannot write the profile is never stopped: it could not run the interview.
 */
export async function assertProfileAsked(deps: Deps, actor: Actor, skip: boolean | undefined) {
  if (skip) return;
  const facts = await loadAiFacts(deps, actor);
  if (facts.profileEmpty && facts.canDraftProfile && !facts.draftWaiting) {
    throw new AppError("conflict", PROFILE_FIRST);
  }
}
