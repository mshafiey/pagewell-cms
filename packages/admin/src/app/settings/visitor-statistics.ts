import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { readAppSettings, saveAppSettings, turnApp } from "../apps/apps.api";
import { InstalledApps } from "../apps/installed-apps";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { Button } from "../shared/ui/button";
import { Control, FormField } from "../shared/ui/form-field";
import { type Counter, type CounterService, counterOf, counterSettings } from "./visitor-statistics.logic";

/** The app that counts visitors (`@pagewell/plugin-analytics`). */
export const STATISTICS_APP = "analytics";

/** Visitor statistics: which service counts, and the site's id there. Saving turns the app on. */
@Component({
  selector: "pw-visitor-statistics",
  imports: [FormsModule, Button, Control, FormField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="cn-stats" class="mb-3 font-semibold">Visitor statistics</h2>
    <form (ngSubmit)="save()">
      <div class="grid items-end gap-3 sm:grid-cols-2">
        <pw-form-field label="Service">
          <select pwSelect name="provider" [ngModel]="counter().service" (ngModelChange)="choose($event)">
            <option value="cloudflare">Cloudflare Web Analytics</option>
            <option value="ga4">Google Analytics</option>
          </select>
        </pw-form-field>
        <pw-form-field [label]="counter().service === 'ga4' ? 'Measurement ID (G-XXXXXXXXXX)' : 'Site token'" [error]="problem()">
          <input pwInput dir="ltr" name="value" autocomplete="off" [ngModel]="counter().value" (ngModelChange)="counter.set({ service: counter().service, value: $event })" />
        </pw-form-field>
      </div>
      @if (counter().service === "ga4") {
        <p class="mt-2 text-xs text-fg-muted">Visitors see a cookie notice first. Google counts nobody until they accept.</p>
      }
      <button pwButton type="submit" class="mt-3" [disabled]="!ready()" [busy]="attempt.busy()">Save statistics</button>
    </form>
    @if (done()) { <p role="status" class="mt-2 text-sm text-success-soft-fg">Saved. Visitors see it right away.</p> }
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class VisitorStatistics {
  private readonly api = inject(Api);
  private readonly apps = inject(InstalledApps);
  /** The app is on: only then the server gives its settings. */
  readonly on = input.required<boolean>();
  private readonly stored = signal<Record<string, unknown>>({});
  protected readonly counter = signal<Counter>(counterOf({}));
  /** Not before the stored settings are here: a save must not lose them. */
  protected readonly ready = signal(false);
  protected readonly problem = signal("");
  protected readonly done = signal(false);
  protected readonly attempt = new Attempt();
  readonly unsaved = computed(
    () => this.ready() && JSON.stringify(this.counter()) !== JSON.stringify(counterOf(this.stored())),
  );

  constructor() {
    effect(() => {
      const on = this.on();
      untracked(() => {
        if (!this.ready()) void this.load(on);
      });
    });
  }

  private async load(on: boolean): Promise<void> {
    const read = async () => {
      if (on) this.show((await readAppSettings(this.api, STATISTICS_APP)).values);
      this.ready.set(true);
    };
    await this.attempt.run(read, "Could not load the statistics settings.");
  }

  /** The other service shows its own stored id. */
  protected choose(service: CounterService): void {
    this.counter.set(counterOf({ ...this.stored(), provider: service }));
  }

  protected async save(): Promise<void> {
    this.done.set(false);
    this.problem.set("");
    const save = async () => {
      if (!this.on()) {
        await turnApp(this.api, STATISTICS_APP, true);
        // Settings of an earlier time come back with the app.
        this.stored.set((await readAppSettings(this.api, STATISTICS_APP)).values);
        await this.apps.load();
      }
      const values = counterSettings(this.stored(), this.counter());
      this.show((await saveAppSettings(this.api, STATISTICS_APP, values)).values);
    };
    const refused = (err: unknown) => {
      this.problem.set(problemOf(err, "measurementId") || problemOf(err, "token"));
      if (this.problem()) this.attempt.error.set("");
    };
    this.done.set(await this.attempt.run(save, "Could not save statistics.", refused));
  }

  private show(values: Record<string, unknown>): void {
    this.stored.set(values);
    this.counter.set(counterOf(values));
  }
}
