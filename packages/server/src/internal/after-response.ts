import type { Context } from "hono";
import type { ServerEnv } from "../env.js";

/**
 * Work whose result must not show in the answer or its timing (is this email known?): it runs after
 * the response through the `Background` port. A failure is logged by name only, never shown.
 */
export function afterResponse(c: Context<ServerEnv>, task: () => Promise<unknown>): void {
  const log = c.get("deps").log;
  c.env.platform.background.run(
    task().catch((err: unknown) => log.error("background task failed", { error: (err as Error)?.name })),
  );
}
