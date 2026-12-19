import type { Logger } from "@pagewell/core";
import type { Background } from "@pagewell/core/ports";

/** Work after the reply, kept until it ends; `drain()` waits for it before the process stops. */
export type NodeBackground = Background & { drain(): Promise<void> };

export function nodeBackground(log: Logger): NodeBackground {
  const running = new Set<Promise<unknown>>();
  return {
    run(task) {
      const tracked = task.then(
        () => undefined,
        (error: unknown) => log.error("background task failed", { error }),
      );
      running.add(tracked);
      void tracked.finally(() => running.delete(tracked));
    },
    async drain() {
      while (running.size > 0) await Promise.all(running);
    },
  };
}
