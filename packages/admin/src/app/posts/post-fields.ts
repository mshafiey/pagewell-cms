import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { listApps } from "../apps/apps.api";
import { ScreenFields } from "../apps/screen-fields";
import { type FormValues, formValues, itemData } from "../apps/screen-form";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import {
  type PostFieldsApp,
  perLocaleData,
  perLocaleValues,
  postFieldsApps,
  readPostFields,
  readPostLocales,
  savePostFields,
} from "./post-fields.api";

/**
 * The extra fields apps add to one post (for example a corrections note), one box per app, and for
 * per-language fields one part per translation. Each box saves on its own; the app's schema checks
 * every save, and a live post needs publish rights.
 */
@Component({
  selector: "pw-post-fields",
  imports: [RouterLink, ScreenFields],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    form, fieldset {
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
        @if (app.perLocale) {
          @for (l of locales(); track l) {
            <fieldset class="stack" [attr.lang]="l">
              <legend>{{ language(l) }}</legend>
              <pw-screen-fields [fields]="app.fields" [values]="localeValues()[app.plugin]?.[l] ?? {}" (changed)="setIn(app.plugin, l, $event.key, $event.value)" />
            </fieldset>
          }
        } @else {
          <pw-screen-fields [fields]="app.fields" [values]="values()[app.plugin] ?? {}" (changed)="set(app.plugin, $event.key, $event.value)" />
        }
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
  /** The post's languages, for per-language fields. */
  protected readonly locales = signal<string[]>([]);
  protected readonly values = signal<Record<string, FormValues>>({});
  /** App id → locale → the form's values, for per-language fields. */
  protected readonly localeValues = signal<Record<string, Record<string, FormValues>>>({});
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly language = (locale: string) => localeName(locale);

  constructor() {
    effect(() => void this.load(this.id()));
  }

  protected set(plugin: string, key: string, value: string | boolean): void {
    this.values.update((all) => ({ ...all, [plugin]: { ...all[plugin], [key]: value } }));
  }

  protected setIn(plugin: string, locale: string, key: string, value: string | boolean): void {
    this.localeValues.update((all) => {
      const app = all[plugin] ?? {};
      return { ...all, [plugin]: { ...app, [locale]: { ...app[locale], [key]: value } } };
    });
  }

  protected async save(app: PostFieldsApp): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      if (app.perLocale) {
        const body = perLocaleData(app.fields, this.localeValues()[app.plugin] ?? {});
        const { data } = await savePostFields(this.api, this.id(), app.plugin, body);
        const shown = perLocaleValues(app.fields, data, this.locales());
        this.localeValues.update((all) => ({ ...all, [app.plugin]: shown }));
      } else {
        const body = itemData(app.fields, this.values()[app.plugin] ?? {});
        const { data } = await savePostFields(this.api, this.id(), app.plugin, body);
        this.values.update((all) => ({ ...all, [app.plugin]: formValues(app.fields, data) }));
      }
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
      const [apps, saved, locales] = await Promise.all([
        listApps(this.api),
        readPostFields(this.api, id),
        readPostLocales(this.api, id),
      ]);
      if (id !== this.id()) return;
      const shown = postFieldsApps(apps);
      const [each, one] = [shown.filter((a) => a.perLocale), shown.filter((a) => !a.perLocale)];
      this.locales.set(locales);
      this.values.set(Object.fromEntries(one.map((a) => [a.plugin, formValues(a.fields, saved[a.plugin])])));
      this.localeValues.set(
        Object.fromEntries(each.map((a) => [a.plugin, perLocaleValues(a.fields, saved[a.plugin], locales)])),
      );
      this.apps.set(shown);
    } catch (err) {
      if (id === this.id()) this.error.set(errorMessage(err, "Could not load this post."));
    }
  }
}
