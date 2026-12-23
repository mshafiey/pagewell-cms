import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Api, problemOf } from "../core/api";
import type { HoldsWork } from "../core/unsaved.guard";
import { TextField } from "../forms/text-field";
import { isChanged, onTopOf, type SearchForm, searchForm, searchInput } from "./search-form";
import { SettingsEditor } from "./settings-editor";

const CODES = ["google", "bing"] as const;

/** The ownership codes of Google and Bing, and the two switches for AI crawlers. Live at once. */
@Component({
  selector: "pw-search-and-ai",
  imports: [RouterLink, TextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Search engines and AI</h1>
    @if (edit.form(); as form) {
      <form class="stack" (submit)="$event.preventDefault(); edit.save()">
        <section class="card stack" aria-labelledby="codes-title">
          <h2 id="codes-title">Prove the website is yours</h2>
          <p class="muted">Google and Bing give you a code to show that the website is yours. Then they tell you how people
            find it. Paste the code here, or the whole line they show for the “HTML tag” or “meta tag” way.</p>
          <pw-text-field label="Google Search Console" dir="ltr" [value]="form.google" [problem]="edit.problems()['google'] ?? ''"
            (changed)="edit.change({ ...form, google: $event })" />
          <pw-text-field label="Bing Webmaster Tools" dir="ltr" [value]="form.bing" [problem]="edit.problems()['bing'] ?? ''"
            (changed)="edit.change({ ...form, bing: $event })" />
        </section>
        <section class="card stack" aria-labelledby="ai-title">
          <h2 id="ai-title">What AI may read</h2>
          <p class="muted">Your website asks AI companies to follow this. The well-known ones do; nobody can force the others.</p>
          <label class="choice">
            <input type="checkbox" [checked]="form.search" (change)="edit.change({ ...form, search: $any($event.target).checked })" />
            <span>AI assistants may read my website to answer questions<br />
              <span class="muted">They can then name your website in an answer, like a search engine.</span></span>
          </label>
          <label class="choice">
            <input type="checkbox" [checked]="form.training" (change)="edit.change({ ...form, training: $any($event.target).checked })" />
            <span>AI companies may train their AI with my website<br />
              <span class="muted">Your words become part of what their AI learns from.</span></span>
          </label>
        </section>
        <button type="submit" [disabled]="edit.busy() || !unsaved()">Save</button>
      </form>
    } @else if (!edit.error()) {
      <p class="muted">Loading…</p>
    }
    @if (edit.notice()) { <p role="status" class="ok">{{ edit.notice() }}</p> }
    @if (edit.error()) { <p role="alert" class="error">{{ edit.error() }}</p> }
  `,
})
export class SearchAndAi implements HoldsWork {
  protected readonly edit = new SettingsEditor<SearchForm>(inject(Api), {
    ...{ fill: searchForm, isChanged, onTopOf, input: searchInput },
    problems: (err) =>
      Object.fromEntries(
        CODES.filter((code) => problemOf(err, `verification.${code}`)).map((code) => [
          code,
          "This is not a code. It has only letters, numbers, - and _.",
        ]),
      ),
  });
  readonly unsaved = this.edit.unsaved;

  constructor() {
    void this.edit.load();
  }
}
