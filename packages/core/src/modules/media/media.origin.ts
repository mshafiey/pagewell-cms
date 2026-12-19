import type { MediaListQuery } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { aiCreatedIds } from "../audit/audit.repo.js";
import { listMedia } from "./media.service.js";

/**
 * The media library for the AI, each item marked `aiMade` (from the audit log: a hint, never used for
 * a rights decision).
 */
export async function listMediaWithOrigin(deps: Deps, actor: Actor, query: MediaListQuery) {
  const page = await listMedia(deps, actor, query);
  const ai = await aiCreatedIds(
    deps.db,
    "media",
    page.items.map((m) => m.id),
  );
  return { ...page, items: page.items.map((m) => ({ ...m, aiMade: ai.has(m.id) })) };
}
