import { computed, Injectable, inject, signal } from "@angular/core";
import type { PresetId, SandboxView } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { Site } from "../core/site";
import { changeSample, loadSample, readSample, startSample, stopSample } from "./sample.api";
import { TEMPLATES } from "./templates";

/** The sample site, shared by the banner, the card on "Your site" and the setup. Owner only: `view` stays null for others. */
@Injectable({ providedIn: "root" })
export class SampleStore {
  private readonly api = inject(Api);
  private readonly auth = inject(Auth);
  private readonly site = inject(Site);
  readonly view = signal<SandboxView | null>(null);
  readonly busy = signal(false);
  readonly error = signal("");
  readonly active = computed(() => this.view()?.active === true);
  readonly current = computed(() => TEMPLATES.find((t) => t.id === this.view()?.preset) ?? null);

  async load(): Promise<void> {
    this.error.set("");
    const owner = this.auth.user()?.role === "owner";
    this.view.set(owner ? await readSample(this.api).catch(() => null) : null);
  }

  start(preset: PresetId): Promise<boolean> {
    return this.change(() => startSample(this.api, preset));
  }

  switchTo(preset: PresetId): Promise<boolean> {
    return this.change(() => loadSample(this.api, preset));
  }

  stop(): Promise<boolean> {
    return this.change(() => stopSample(this.api));
  }

  /** True when it worked. A refusal shows, and so does the site as it is now. */
  private async change(run: () => Promise<SandboxView>): Promise<boolean> {
    this.busy.set(true);
    this.error.set("");
    const { view, error } = await changeSample(this.api, run);
    if (view) this.view.set(view);
    if (error) this.error.set(errorMessage(error, "Something went wrong. Please try again."));
    else void this.site.load(); // the sample has its own name and languages
    this.busy.set(false);
    return !error;
  }
}
