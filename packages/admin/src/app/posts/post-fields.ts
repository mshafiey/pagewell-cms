import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { dirOf, isLocale } from "@pagewell/i18n";
import type { Post } from "@pagewell/schemas";
import { listApps } from "../apps/apps.api";
import { ScreenFields } from "../apps/screen-fields";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import {
  ALL_LANGUAGES,
  type FieldParts,
  fieldParts,
  fieldsBody,
  type PostFieldsApp,
  partsOf,
  postFieldsApps,
  readPostFields,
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
    <p><a [routerLink]="['/posts', id()]">← Post</a></p>
    <h1>Post: fields from apps</h1>
    @if (apps() === null && !error()) {
      <p class="muted">Loading…</p>
    } @else if (apps()?.length === 0) {
      <p class="muted">No app that is on adds fields to posts.</p>
    }
    @for (app of apps(); track app.plugin) {
      <form class="stack" (submit)="$event.preventDefault(); save(app)">
        <h2>{{ app.label }}</h2>
        @for (part of parts(app); track part) {
          @if (part === all) {
            <pw-screen-fields [fields]="app.fields" [values]="values()[app.plugin]?.[part] ?? {}" (changed)="set(app.plugin, part, $event.key, $event.value)" />
          } @else {
            <fieldset class="stack" [attr.lang]="part" [attr.dir]="dir(part)">
              <legend>{{ language(part) }}</legend>
              <pw-screen-fields [fields]="app.fields" [values]="values()[app.plugin]?.[part] ?? {}" (changed)="set(app.plugin, part, $event.key, $event.value)" />
            </fieldset>
          }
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
  /** The post as this person opened it: every box saves over this version. */
  private readonly post = signal<Post | null>(null);
  /** The post's languages, for per-language fields. */
  private readonly locales = computed(() => this.post()?.translations.map((t) => t.locale) ?? []);
  /** App id → its parts' form values. */
  protected readonly values = signal<Record<string, FieldParts>>({});
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly all = ALL_LANGUAGES;
  protected readonly language = (locale: string) => localeName(locale);
  /** The text direction of a known language; none for another, so the page's own applies. */
  protected readonly dir = (locale: string) => (isLocale(locale) ? dirOf(locale) : null);
  protected readonly parts = (app: PostFieldsApp) => partsOf(app, this.locales());

  constructor() {
    effect(() => void this.load(this.id()));
  }

  protected set(plugin: string, part: string, key: string, value: string | boolean): void {
    this.values.update((all) => {
      const parts = all[plugin] ?? {};
      return { ...all, [plugin]: { ...parts, [part]: { ...parts[part], [key]: value } } };
    });
  }

  protected async save(app: PostFieldsApp): Promise<void> {
    const post = this.post();
    if (!post) return;
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      const body = fieldsBody(app, this.values()[app.plugin] ?? {});
      const { data, updatedAt } = await savePostFields(this.api, post, app.plugin, body);
      // The screen went on to another post while this one was saved.
      if (post.id !== this.id()) return;
      this.post.set({ ...post, updatedAt });
      const shown = fieldParts(app, data, this.locales());
      this.values.update((all) => ({ ...all, [app.plugin]: shown }));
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
      const [apps, { post, saved }] = await Promise.all([listApps(this.api), readPostFields(this.api, id)]);
      if (id !== this.id()) return;
      const shown = postFieldsApps(apps);
      this.post.set(post);
      this.values.set(
        Object.fromEntries(shown.map((a) => [a.plugin, fieldParts(a, saved[a.plugin], this.locales())])),
      );
      this.apps.set(shown);
    } catch (err) {
      if (id === this.id()) this.error.set(errorMessage(err, "Could not load this post."));
    }
  }
}
