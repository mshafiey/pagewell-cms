import { AppError } from "../errors.js";

/** For a person who approves, publishes or sends back what they saw. */
export const LOOK_AGAIN = "It was changed after you opened it. Look at it again first.";
/** For a caller that writes over what it read. */
export const readAgain = (kind: "post" | "page" | "item") =>
  `The ${kind} changed. Read it again, then make your change.`;

/**
 * `baseRevision` is the `updatedAt` the caller read. Changed since → conflict with `message`. The write
 * checks the version again (ADR 0072); call this after the rights checks so it reveals nothing.
 */
export function assertBaseRevision(current: string, baseRevision: string | undefined, message: string): void {
  if (baseRevision !== undefined && baseRevision !== current) throw new AppError("conflict", message);
}
