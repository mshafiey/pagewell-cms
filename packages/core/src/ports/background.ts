/**
 * Port for work after the reply (store a page in the cache, call a webhook). Best effort:
 * anything that must happen goes into the database batch instead.
 */
export type Background = { run(task: Promise<unknown>): void };

/** Test fake: keeps every task; `settle()` waits for all of them and says how each ended. */
export type CollectingBackground = Background & {
  settle(): Promise<PromiseSettledResult<unknown>[]>;
};

export function collectingBackground(): CollectingBackground {
  const tasks: Promise<PromiseSettledResult<unknown>>[] = [];
  return {
    run(task) {
      // Settled at once, so a rejected task never becomes an unhandled rejection.
      tasks.push(
        task.then(
          (value) => ({ status: "fulfilled", value }),
          (reason: unknown) => ({ status: "rejected", reason }),
        ),
      );
    },
    // Tasks may start more tasks: wait until no new one arrives.
    async settle() {
      let seen: number;
      do {
        seen = tasks.length;
        await Promise.all(tasks);
      } while (seen !== tasks.length);
      return Promise.all(tasks);
    },
  };
}
