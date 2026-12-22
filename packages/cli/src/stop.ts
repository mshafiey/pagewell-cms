import type { NodeSite } from "@pagewell/adapter-node";
import type { Out } from "./site.js";

/** Closes the site when the terminal or the host asks the process to stop. A failed close exits 1. */
export function stopOnSignal(
  site: Pick<NodeSite, "close">,
  out: Out,
  host: Pick<NodeJS.Process, "once" | "exit"> = process,
): void {
  const stop = () =>
    void site.close().then(
      () => host.exit(0),
      (error: unknown) => {
        out(`The site did not close cleanly: ${(error as Error).message}`);
        host.exit(1);
      },
    );
  host.once("SIGINT", stop);
  host.once("SIGTERM", stop);
}
