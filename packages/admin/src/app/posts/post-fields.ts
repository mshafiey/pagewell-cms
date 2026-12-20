import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { listApps } from "../apps/apps.api";
import { ScreenFields } from "../apps/screen-fields";
import { type FormValues, formValues, itemData } from "../apps/screen-form";
import { Api, errorMessage } from "../core/api";
import { type PostFieldsApp, postFieldsApps, readPostFields, savePostFields } from "./post-fields.api";

/**
 * The extra fields apps add to one post (for example a corrections note), one box per app. Each box
 * saves on its own; the app's schema checks every save, and a live post needs publish rights.
 */
@Component({
  selector: "pw-post-fields",
  imports: [RouterLink, ScreenFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    form {
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 1rem;
    }
  `,
  template: `
    <p><a routerLink="/approvals">← Approvals</a></p>
    <h1>Post: fields from apps</h1>
    @if (apps() === null && !error()) {
      <p class="muted">Loading…</p>
    } @else if (apps()?.length === 0) {
      <p class="muted">No app that is on adds fields to posts.</p>
    }
    @for (app of apps(); track app.plugin) {
      <form class="stack" (submit)="$event.preventDefault(); save(app)">
        <h2>{{ app.label }}</h2>
        <pw-screen-fields [fields]="app.fields" [values]="values()[app.plugin] ?? {}" (changed)="set(app.plugin, $event.key, $event.value)" />
        <div class="row"><button type="submit" [disabled]="busy()">Save {{ app.label }}</button></div>
      </form>
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class PostFields {
  private readonly api = inject(Api);
  readonly id = input.required<string>();
  protected readonly apps = signal<PostFieldsApp[] | null>(null);
  protected readonly values = signal<Record<string, FormValues>>({});
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  constructor() {
    effect(() => void this.load(this.id()));
  }

  protected set(plugin: string, key: string, value: string | boolean): void {
    this.values.update((all) => ({ ...all, [plugin]: { ...all[plugin], [key]: value } }));
  }

  protected async save(app: PostFieldsApp): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      const body = itemData(app.fields, this.values()[app.plugin] ?? {});
      const { data } = await savePostFields(this.api, this.id(), app.plugin, body);
      this.values.update((all) => ({ ...all, [app.plugin]: formValues(app.fields, data) }));
      this.notice.set("Saved.");
    } catch (err) {
      this.error.set(errorMessage(err, "Could not save these fields."));
    } finally {
      this.busy.set(false);
    }
  }

  private async load(id: string): Promise<void> {
    this.apps.set(null);
    this.error.set("");
    try {
      const [apps, saved] = await Promise.all([listApps(this.api), readPostFields(this.api, id)]);
      if (id !== this.id()) return;
      const shown = postFieldsApps(apps);
      this.values.set(
        Object.fromEntries(shown.map((a) => [a.plugin, formValues(a.fields, saved[a.plugin])])),
      );
      this.apps.set(shown);
    } catch (err) {
      if (id === this.id()) this.error.set(errorMessage(err, "Could not load this post."));
    }
  }
}
