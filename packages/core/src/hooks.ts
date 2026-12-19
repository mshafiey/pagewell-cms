import type { Logger } from "./logger.js";

/**
 * Typed hook events: event name → payload. Modules and plugins add their events by
 * declaration merging (`declare module "@pagewell/core" { interface HookEvents { ... } }`).
 */
// biome-ignore lint/suspicious/noEmptyInterface: filled by declaration merging in later modules.
export interface HookEvents {}

export type HookHandler<P> = (payload: P) => void | Promise<void>;

export type Hooks<E extends object = HookEvents> = {
  /** Registers a handler. Returns a function that removes it. */
  on<K extends keyof E & string>(event: K, handler: HookHandler<E[K]>): () => void;
  /** Runs handlers one by one in registration order. Returns how many failed. */
  emit<K extends keyof E & string>(event: K, payload: E[K]): Promise<{ failed: number }>;
};

/**
 * Observer bus. A failing handler is logged and skipped: one plugin must never break
 * a save or the other handlers. Handlers run in order so their effects are predictable.
 */
export function createHooks<E extends object = HookEvents>(log: Logger): Hooks<E> {
  const handlers = new Map<string, HookHandler<never>[]>();

  return {
    on(event, handler) {
      const list = handlers.get(event) ?? [];
      list.push(handler as HookHandler<never>);
      handlers.set(event, list);
      return () => {
        const current = handlers.get(event) ?? [];
        handlers.set(
          event,
          current.filter((h) => h !== handler),
        );
      };
    },
    async emit(event, payload) {
      let failed = 0;
      // Copy, so handlers added or removed during emit do not change this run.
      for (const handler of [...(handlers.get(event) ?? [])]) {
        try {
          await (handler as HookHandler<typeof payload>)(payload);
        } catch (err) {
          failed++;
          log.error("hook handler failed", { event, err });
        }
      }
      return { failed };
    },
  };
}
