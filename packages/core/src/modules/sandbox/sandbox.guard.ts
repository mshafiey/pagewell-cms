import { AppError } from "../../errors.js";
import type { ContentGuard } from "../content-guard.js";
import { findSandbox } from "./sandbox.repo.js";

/**
 * Real content waits until the sandbox is off, because turning it off deletes all content. The
 * content guard: register it once at startup with `registerContentGuard(assertNoSandbox)`.
 */
export const assertNoSandbox: ContentGuard = async (deps) => {
  if (await findSandbox(deps.db)) {
    throw new AppError(
      "conflict",
      "The sample site is on. The owner stops it on Home in the admin panel first",
    );
  }
};
