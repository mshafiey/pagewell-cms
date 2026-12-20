import { ChangeDetectionStrategy, Component, inject, input, type OnInit, signal } from "@angular/core";
import type { PluginInfo } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { listApps, readAppSettings, saveAppSettings, settingsApps } from "./apps.api";
import { ScreenFields } from "./screen-fields";
import { type FormValues, formValues, settingsBody } from "./screen-form";

/**
 * An app's settings, drawn from the form the app declares. Only owners and admins may open it; a
 * change applies at once, and the app's own schema checks every save.
 */
@Component({
  selector: "pw-app-settings",
  imports: [ScreenFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (app(); as app) {
      <h1>{{ app.about.name }}: settings</h1>
      <form class="stack" (submit)="$event.preventDefault(); save()">
        <pw-screen-fields [fields]="app.settings" [values]="values()" (changed)="set($event.key, $event.value)" />
        <div class="row"><button type="submit" [disabled]="busy()">Save</button></div>
      </form>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class AppSettings implements OnInit {
  private readonly api = inject(Api);
  readonly plugin = input.required<string>();
  protected readonly app = signal<PluginInfo | null>(null);
  protected readonly values = signal<FormValues>({});
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  /** What the server holds, so settings the form does not show are sent back unchanged. */
  private stored: Record<string, unknown> = {};

  ngOnInit(): void {
    void this.load();
  }

  protected set(key: string, value: string | boolean): void {
    this.values.update((all) => ({ ...all, [key]: value }));
  }

  protected async save(): Promise<void> {
    const fields = this.app()?.settings ?? [];
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      const { values } = await saveAppSettings(
        this.api,
        this.plugin(),
        settingsBody(fields, this.stored, this.values()),
      );
      this.show(values);
      this.notice.set("Saved. The change applies now.");
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save the settings."));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const app = settingsApps(await listApps(this.api)).find((p) => p.id === this.plugin()) ?? null;
      if (!app) {
        this.error.set("This app has no settings here. Is the app on?");
        return;
      }
      this.app.set(app);
      this.show((await readAppSettings(this.api, this.plugin())).values);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the settings."));
    }
  }

  private show(values: Record<string, unknown>): void {
    this.stored = values;
    this.values.set(formValues(this.app()?.settings ?? [], values));
  }
}
