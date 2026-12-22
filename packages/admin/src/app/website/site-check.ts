import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
} from "@angular/core";
import type { Locale, Page, SiteCheckAnswer } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import type { SiteDraft } from "../pages/pages.api";
import { type CheckGroup, checkGroups } from "./check-groups";
import { readCheck } from "./website.api";

export type PageInLanguage = { page: string; locale: Locale };

/** The Check of the site preview, per language: the same list the AI's `check_website` reads. */
@Component({
  selector: "pw-site-check",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
      margin-block-end: 1.5rem;
    }
    summary {
      cursor: pointer;
      font-weight: 700;
    }
    h3 {
      font-size: 1rem;
      margin-block: 1rem 0;
    }
    ul {
      list-style: none;
      margin-block: 0;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
    p {
      margin-block: 0.2rem;
    }
  `,
  template: `
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    } @else if (groups(); as all) {
      <details class="card">
        <summary>Check: {{ summary() }}</summary>
        @for (group of all; track group.locale) {
          <h3>{{ name(group.locale) }}</h3>
          <ul [attr.aria-label]="name(group.locale)">
            @for (item of group.items; track item.id) {
              <li>
                <strong dir="auto">{{ item.name }}</strong>
                <p>{{ item.note }}</p>
                <p class="muted">{{ item.fix }}</p>
                @if (item.canShow) {
                  <button type="button" class="secondary" [attr.aria-label]="'Show ' + item.name + ' in ' + name(group.locale)" (click)="show.emit({ page: item.id, locale: group.locale })">Show</button>
                }
              </li>
            }
          </ul>
        }
      </details>
    }
  `,
})
export class SiteCheck {
  private readonly api = inject(Api);
  /** The preview as the screen shows it; a new one is checked again. */
  readonly draft = input.required<SiteDraft>();
  readonly pages = input.required<Page[]>();
  readonly show = output<PageInLanguage>();
  private readonly answer = signal<SiteCheckAnswer | null>(null);
  protected readonly error = signal("");
  protected readonly groups = computed<CheckGroup[] | null>(() => {
    const answer = this.answer();
    return answer && checkGroups(answer, this.pages(), this.draft().parts);
  });
  protected readonly summary = computed(() => {
    const count = this.groups()?.reduce((sum, group) => sum + group.items.length, 0) ?? 0;
    if (count === 0) return "nothing is missing";
    return count === 1 ? "1 thing to look at" : `${count} things to look at`;
  });
  protected readonly name = (locale: string) => localeName(locale);

  constructor() {
    effect(() => void this.check(this.draft()));
  }

  private async check(draft: SiteDraft): Promise<void> {
    try {
      const answer = await readCheck(this.api);
      if (draft !== this.draft()) return;
      this.answer.set(answer);
      this.error.set("");
    } catch (err) {
      if (draft === this.draft()) this.error.set(errorMessage(err, "Could not check the website."));
    }
  }
}
