import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Page } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { localeName } from "../core/locale-name";
import { mayPublish } from "../core/roles";
import { STATUS_LABEL } from "../core/status";
import { listPages } from "./pages.api";

/** Every page of the site with its state; a page opens in the edit screen. */
@Component({
  selector: "pw-pages-list",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: start;
      padding-block: 0.5rem;
      padding-inline-end: 1rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <h1>Pages</h1>
    @if (mayPublish) { <p><a routerLink="/pages/trash">Trash</a></p> }
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    } @else if (pages() === null) {
      <p class="muted">Loading…</p>
    } @else if (pages()?.length === 0) {
      <p class="muted">This site has no pages yet.</p>
    } @else {
      <table class="card">
        <thead><tr><th>Title</th><th>State</th><th>Languages</th></tr></thead>
        <tbody>
          @for (page of pages(); track page.id) {
            <tr>
              <td><a [routerLink]="['/pages', page.id]">{{ page.translations[0]?.title }}</a></td>
              <td>{{ status[page.status] }}{{ page.isHome ? ", home page" : "" }}</td>
              <td>{{ languages(page) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (next()) { <button type="button" class="secondary" (click)="load()">Show more</button> }
    }
  `,
})
export class PagesList {
  private readonly api = inject(Api);
  protected readonly mayPublish = mayPublish(inject(Auth).user()?.role);
  protected readonly status = STATUS_LABEL;
  protected readonly pages = signal<Page[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly error = signal("");

  constructor() {
    void this.load();
  }

  protected languages(page: Page): string {
    return page.translations.map((t) => localeName(t.locale)).join(", ");
  }

  protected async load(): Promise<void> {
    try {
      const list = await listPages(this.api, this.next());
      this.pages.update((old) => [...(old ?? []), ...list.items]);
      this.next.set(list.nextCursor);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the pages."));
    }
  }
}
