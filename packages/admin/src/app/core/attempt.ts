import { signal } from "@angular/core";
import { errorMessage } from "./api";

/** One button's call to the server: busy while it runs, then done or a message for the person. */
export class Attempt {
  readonly busy = signal(false);
  readonly error = signal("");

  /** True when it worked. `refused` sees the error first, to put a problem next to its field. */
  async run(
    action: () => Promise<void>,
    failure: string,
    refused?: (err: unknown) => void,
  ): Promise<boolean> {
    this.busy.set(true);
    this.error.set("");
    try {
      await action();
      return true;
    } catch (err) {
      this.error.set(errorMessage(err, failure));
      refused?.(err);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
