import { ChangeDetectionStrategy, Component, computed, inject, viewChild } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { RouterLink } from "@angular/router";
import { InstalledApps } from "../apps/installed-apps";
import { Api, problemOf } from "../core/api";
import type { HoldsWork } from "../core/unsaved.guard";
import { Button } from "../shared/ui/button";
import { Card } from "../shared/ui/card";
import { Control, FormField } from "../shared/ui/form-field";
import { PageHeader } from "../shared/ui/page-header";
import {
  type AiForm,
  aiForm,
  aiInput,
  type CodesForm,
  codesForm,
  codesInput,
  isChanged,
  onTopOf,
} from "./search-form";
import { SettingsEditor } from "./settings-editor";
import { STATISTICS_APP, VisitorStatistics } from "./visitor-statistics";

const CODES = ["google", "bing"] as const;
const BAD_CODE = "This is not a code. It has only letters, numbers, - and _.";

/** Connections: visitor statistics, search engine ownership codes, and what AI may read. */
@Component({
  selector: "pw-connections-page",
  imports: [FormsModule, RouterLink, Button, Card, Control, FormField, PageHeader, VisitorStatistics],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "pw-kit block", "(window:beforeunload)": "unsaved() && $event.preventDefault()" },
  template: `
    <a routerLink="/settings" class="mb-2 inline-block text-sm text-primary underline">← Settings</a>
    <pw-page-header title="Connections" description="Connect statistics and search engines." />
    @if (error(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (notice(); as n) { <p role="status" class="mb-3 rounded-lg bg-success-soft p-3 text-sm text-success-soft-fg">{{ n }}</p> }
    <div class="grid max-w-2xl gap-4">
      @if (statistics(); as app) {
        <section pwPanel aria-labelledby="cn-stats"><pw-visitor-statistics [on]="app.status !== 'off'" /></section>
      }
      @if (codes.form(); as form) {
        <section pwPanel aria-labelledby="cn-seo">
          <h2 id="cn-seo" class="mb-3 font-semibold">Search engines</h2>
          <form (ngSubmit)="save(codes)">
            <div class="grid gap-3 sm:grid-cols-2">
              <pw-form-field label="Google Search Console code" [error]="codes.problems()['google'] ?? ''">
                <input pwInput dir="ltr" name="google" autocomplete="off" [ngModel]="form.google" (ngModelChange)="codes.patch({ google: $event })" />
              </pw-form-field>
              <pw-form-field label="Bing Webmaster code" [error]="codes.problems()['bing'] ?? ''">
                <input pwInput dir="ltr" name="bing" autocomplete="off" [ngModel]="form.bing" (ngModelChange)="codes.patch({ bing: $event })" />
              </pw-form-field>
            </div>
            <p class="mt-2 text-xs text-fg-muted">The code, or the whole tag. It is added to your home page.</p>
            <button pwButton type="submit" class="mt-3" [busy]="codes.busy()">Save codes</button>
          </form>
        </section>
      }
      @if (ai.form(); as form) {
        <section pwPanel aria-labelledby="cn-ai">
          <h2 id="cn-ai" class="mb-3 font-semibold">What AI may read</h2>
          <form (ngSubmit)="save(ai)">
            <label class="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" class="size-5 shrink-0" [checked]="form.search" (change)="ai.patch({ search: $any($event.target).checked })" />
              AI assistants may read my website to answer questions
            </label>
            <label class="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" class="size-5 shrink-0" [checked]="form.training" (change)="ai.patch({ training: $any($event.target).checked })" />
              AI companies may train their AI with my website
            </label>
            <p class="mt-2 text-xs text-fg-muted">Your website asks AI companies to follow this. The well-known ones do; nobody can force the others.</p>
            <button pwButton type="submit" class="mt-3" [busy]="ai.busy()">Save choices</button>
          </form>
        </section>
      }
    </div>
  `,
})
export class ConnectionsPage implements HoldsWork {
  private readonly api = inject(Api);
  private readonly apps = inject(InstalledApps);
  protected readonly codes = new SettingsEditor<CodesForm>(this.api, {
    ...{ fill: codesForm, isChanged, onTopOf, input: codesInput },
    problems: (err) =>
      Object.fromEntries(
        CODES.filter((code) => problemOf(err, `verification.${code}`)).map((code) => [code, BAD_CODE]),
      ),
  });
  protected readonly ai = new SettingsEditor<AiForm>(this.api, {
    ...{ fill: aiForm, isChanged, onTopOf, input: aiInput, problems: () => ({}) },
  });
  private readonly counter = viewChild(VisitorStatistics);
  /** The app that counts visitors, when this site has it. */
  protected readonly statistics = computed(() => this.apps.list().find((a) => a.id === STATISTICS_APP));
  protected readonly error = computed(() => this.codes.error() || this.ai.error());
  protected readonly notice = computed(() => this.codes.notice() || this.ai.notice());

  constructor() {
    void this.codes.load();
    void this.ai.load();
    this.apps.load().catch(() => {}); // without the list, the card of the statistics stays away
  }

  unsaved(): boolean {
    return this.codes.unsaved() || this.ai.unsaved() || !!this.counter()?.unsaved();
  }

  protected save(editor: { save: () => Promise<void> }): Promise<void> {
    this.codes.clear();
    this.ai.clear();
    return editor.save();
  }
}
