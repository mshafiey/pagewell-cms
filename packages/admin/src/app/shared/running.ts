import { signal } from "@angular/core";

/**
 * Names the action that runs now, so the button that started it shows `[busy]` (22.8):
 * `running.run("save", () => this.store.save())` and `<button pwButton [busy]="running.is('save')">`.
 */
export class Running {
  private readonly now = signal<string | null>(null);

  /** Is this action running? Without a key: is any action running? */
  is(key?: string): boolean {
    return key === undefined ? this.now() !== null : this.now() === key;
  }

  async run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const before = this.now(); // a run inside a run (an autosave before a publish) gives the name back
    this.now.set(key);
    try {
      return await work();
    } finally {
      this.now.set(before);
    }
  }
}
