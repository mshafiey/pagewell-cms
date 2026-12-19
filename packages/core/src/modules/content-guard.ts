import type { Deps } from "../deps.js";

/**
 * Refuses new content while the site may not have any yet (for example while sample content
 * fills it). Throws an `AppError` to refuse. The module that owns that state registers it.
 */
export type ContentGuard = (deps: Pick<Deps, "db">) => Promise<void>;

let guard: ContentGuard | null = null;

/** Set once at startup; `null` removes it (tests). One guard per process, like plugin permissions. */
export function registerContentGuard(next: ContentGuard | null): void {
  guard = next;
}

/** Called by services before they make new content. No guard registered: nothing to check. */
export async function assertMayAddContent(deps: Pick<Deps, "db">): Promise<void> {
  if (guard) await guard(deps);
}
