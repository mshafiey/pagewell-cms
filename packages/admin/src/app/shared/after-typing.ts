/** How long a search waits after the last key before it asks the server. */
export const TYPING_MS = 300;

/**
 * Runs the work a short moment after the last call, so a list follows the typing without one request per
 * key (22.12: a search must not need Enter). `cancel` drops a waiting run: call it when the work is done
 * another way (Enter, a new filter) and when the screen closes.
 */
export function afterTyping(work: () => void, ms = TYPING_MS): { (): void; cancel(): void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const typed = () => {
    clearTimeout(timer);
    timer = setTimeout(work, ms);
  };
  typed.cancel = () => clearTimeout(timer);
  return typed;
}
