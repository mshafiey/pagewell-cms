import { AppError } from "../errors.js";

/** A person approves or sends back the version they saw; a change in between is never approved unseen. */
export function assertSeenRevision(current: string, baseRevision?: string): void {
  if (baseRevision !== undefined && baseRevision !== current) {
    throw new AppError("conflict", "It was changed after you opened it. Look at it again first.");
  }
}

/**
 * `baseRevision` is the `updatedAt` the caller read. Changed since → conflict, nothing saved.
 * Check-then-write in one request (not atomic); call it after the rights checks so it reveals nothing.
 */
export function assertBaseRevision(
  kind: "post" | "page" | "item",
  current: string,
  baseRevision?: string,
): void {
  if (baseRevision !== undefined && baseRevision !== current) {
    throw new AppError("conflict", `The ${kind} changed. Read it again, then make your change.`);
  }
}
