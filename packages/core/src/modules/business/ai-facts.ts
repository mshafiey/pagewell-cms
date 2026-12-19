import { type BusinessProfile, BusinessProfileSchema } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { can } from "../../permissions/permissions.js";
import { findAiFactsRow } from "./business.repo.js";

/** What the AI's instructions start from: is there a profile, a waiting draft, open notes. */
export interface AiFacts {
  profileEmpty: boolean;
  draftWaiting: boolean;
  openNotes: number;
  /** The person's role lets their AI write a profile draft. */
  canDraftProfile: boolean;
}

/** True when no language has any filled part and there are no documents. */
export function isProfileEmpty(p: BusinessProfile): boolean {
  if (p.documents.length > 0) return false;
  return p.texts.every((t) =>
    Object.entries(t).every(([k, v]) => k === "locale" || v === "" || (Array.isArray(v) && v.length === 0)),
  );
}

function parseLive(raw: string | null): BusinessProfile | null {
  if (!raw) return null;
  try {
    const parsed = BusinessProfileSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/**
 * The facts in one query. Facts the actor may not read come back as "nothing": an AI acting for
 * an editor sees no notes.
 */
export async function loadAiFacts(deps: Pick<Deps, "db">, actor: Actor): Promise<AiFacts> {
  const row = await findAiFactsRow(deps.db);
  const live = parseLive(row?.live ?? null);
  const readsProfile = can(actor, "business:read");
  return {
    profileEmpty: readsProfile && (!live || isProfileEmpty(live)),
    draftWaiting: readsProfile && row?.draft === 1,
    openNotes: can(actor, "ai_notes:read") ? (row?.open ?? 0) : 0,
    canDraftProfile: can(actor, "business:edit_draft"),
  };
}
