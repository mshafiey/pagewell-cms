import { computed, signal } from "@angular/core";
import type { UpdateSettingsInput } from "@pagewell/schemas";
import type { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { readSettings, type SiteSettings } from "../core/site-locales";
import { saveSettings } from "./settings.api";

/** How one screen turns settings into its form and back. `onTopOf`: `form`'s own changes since `before`, on `now`. */
export type FormRules<Form> = {
  fill: (settings: SiteSettings) => Form;
  isChanged: (before: Form, form: Form) => boolean;
  onTopOf: (now: Form, before: Form, form: Form) => Form;
  input: (form: Form) => UpdateSettingsInput;
  /** The problems of a refused save, by their place in the form. */
  problems: (err: unknown, sent: UpdateSettingsInput) => Record<string, string>;
};

/** The state of a settings form: a save reads the settings again first, so it never undoes another person's change. */
export class SettingsEditor<Form> {
  /** The form as the site has it now. */
  readonly stored = signal<Form | null>(null);
  readonly form = signal<Form | null>(null);
  private readonly attempt = new Attempt();
  readonly busy = this.attempt.busy;
  readonly error = this.attempt.error;
  readonly notice = signal("");
  readonly problems = signal<Record<string, string>>({});
  readonly unsaved = computed(() => {
    const [before, form] = [this.stored(), this.form()];
    return before !== null && form !== null && this.rules.isChanged(before, form);
  });

  constructor(
    private readonly api: Api,
    private readonly rules: FormRules<Form>,
  ) {}

  async load(): Promise<void> {
    await this.attempt.run(async () => {
      this.stored.set(this.rules.fill(await readSettings(this.api)));
      this.form.set(this.stored());
    }, "Could not load the settings. Reload the page.");
  }

  /** `next` gets the form as it is now, not as the screen last drew it: two quick changes both count. */
  change(next: (form: Form) => Form): void {
    this.form.update((form) => form && next(form));
    this.notice.set("");
  }

  patch(change: Partial<Form>): void {
    this.change((form) => ({ ...form, ...change }));
  }

  /** Forgets the messages of the last save. */
  clear(): void {
    this.notice.set("");
    this.error.set("");
    this.problems.set({});
  }

  /** After a save elsewhere: the settings as they are now, with what this person typed on top. */
  async readAgain(): Promise<void> {
    const now = this.rules.fill(await readSettings(this.api));
    const [before, form] = [this.stored(), this.form()];
    this.stored.set(now);
    this.form.set(before && form ? this.rules.onTopOf(now, before, form) : now);
  }

  refuse(problems: Record<string, string>): void {
    this.notice.set("");
    this.problems.set(problems);
    this.error.set("Not saved. Correct the marked fields.");
  }

  async save(): Promise<void> {
    const [before, sent] = [this.stored(), this.form()];
    if (!before || !sent) return;
    this.notice.set("");
    this.problems.set({});
    let input: UpdateSettingsInput = {};
    await this.attempt.run(
      async () => {
        const now = this.rules.fill(await readSettings(this.api));
        input = this.rules.input(this.rules.onTopOf(now, before, sent));
        this.saved(sent, this.rules.fill(await saveSettings(this.api, input)));
      },
      "Could not save. Try again.",
      (err) => {
        const problems = this.rules.problems(err, input);
        if (Object.keys(problems).length > 0) this.refuse(problems);
      },
    );
  }

  /** What the person typed while the save ran stays, still unsaved. */
  private saved(sent: Form, now: Form): void {
    const typed = this.form() ?? sent;
    this.stored.set(now);
    this.form.set(this.rules.onTopOf(now, sent, typed));
    this.notice.set("Saved.");
  }
}
