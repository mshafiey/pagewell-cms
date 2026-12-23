import { DatePipe } from "@angular/common";
import { Component, computed, inject, type OnInit, signal } from "@angular/core";
import type { ThemeView } from "@pagewell/schemas";
import { apiErrorMessage } from "../../core/api-client";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { Button } from "../../shared/ui/button";
import { UiDialog } from "../../shared/ui/dialog";
import { Explainer } from "../../shared/ui/explainer";
import { ToastService } from "../../shared/ui/toast";
import { CodeDialog, type CodeFile } from "./code-dialog";
import { EditSteps } from "./edit-steps";

const NOT_LOADED = "The theme could not be loaded. Try again.";
const ASK_AI =
  "Ask your AI: “Make a theme for my website”. It can start from a talk, a picture or a website you like.";
const FIX_FIRST = "Fix the problems first: tell your AI what the check says.";
const BACK_DONE = "The website from before is in the test preview now. Apply puts it live.";
/** How many past Applies "Go back" offers. */
const BACK_MAX = 3;

/** The Theme tab (32.9a, ADR 0135): what the theme is, its check, its files as code, and Apply, throw away, go back. */
@Component({
  selector: "pw-theme-tab",
  imports: [Button, DatePipe, Explainer],
  template: `
    <pw-explainer id="edit-theme">
      <p>A theme is how your website looks: page templates and one style file. Your AI writes it; you see it here with your own words and photos, then you approve it.</p>
      <p>Your pages, posts, lists and menus stay the same in every theme.</p>
    </pw-explainer>
    @if (failure(); as f) {
      <p role="alert" class="text-sm text-danger">{{ f }}</p>
      <button pwButton variant="secondary" size="sm" class="mt-2" (click)="load()">Try again</button>
    } @else if (view(); as v) {
      @if (v.theme; as t) {
        <p class="text-sm">
          <b>{{ t.name }}</b>
          @if (v.state === "draft") { is waiting in the test preview. The page above shows it. } @else { is on your website. }
        </p>
        <h3 class="mt-4 text-sm font-semibold">Check</h3>
        @if (v.issues.length) {
          <ul class="mt-1 flex flex-col gap-1 text-sm">
            @for (i of v.issues; track $index) {
              <li [class]="i.level === 'error' ? 'text-danger' : 'text-fg-muted'">
                <span class="font-mono text-xs" dir="ltr">{{ i.file }}</span> {{ i.level === "error" ? "Problem:" : "Note:" }} {{ i.message }}
              </li>
            }
          </ul>
        } @else {
          <p class="mt-1 text-sm text-fg-muted">No problems found.</p>
        }
        <button pwButton variant="ghost" size="sm" class="mt-1" [busy]="loading()" (click)="load()">Check again</button>

        <h3 class="mt-4 text-sm font-semibold">Files</h3>
        <ul class="mt-1 flex flex-col" aria-label="Files of the theme">
          @for (f of t.files; track f.name) {
            <li>
              <button type="button" class="pw-press flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start font-mono text-[13px] hover:bg-hover" dir="ltr" (click)="open(f.name)">
                <i class="size-2 shrink-0 rounded-xs" [class]="f.name.endsWith('.css') ? 'bg-primary' : 'bg-every'" aria-hidden="true"></i>
                <span class="flex-1 truncate">{{ f.name }}</span><span class="text-xs text-fg-muted">{{ kb(f.size) }}</span>
              </button>
            </li>
          }
        </ul>

        @if (v.state === "draft" && canApply()) {
          <div class="mt-4 flex flex-wrap gap-2">
            <button pwButton size="sm" [disabled]="errors()" [busy]="steps.running.is('apply')" (click)="apply()">Apply to website</button>
            <button pwButton variant="secondary" size="sm" (click)="throwAway()">Throw away this theme</button>
          </div>
          <p class="mt-2 text-xs text-fg-muted">{{ errors() ? fixFirst : "Undo at the top takes back the last change, also of the theme." }}</p>
        }
      } @else {
        <p class="text-sm">Your website has no theme yet. It uses the colours and letters of Brand.</p>
        <p class="mt-1 text-sm text-fg-muted">{{ askAi }}</p>
      }
      @if (back().length) {
        <h3 class="mt-4 text-sm font-semibold">Go back</h3>
        <p class="mt-1 text-xs text-fg-muted">Brings the whole website from before an Apply into the test preview. Nothing changes for visitors until you apply.</p>
        <div class="mt-2 flex flex-col items-start gap-1">
          @for (a of back(); track a.id) {
            <button pwButton variant="ghost" size="sm" (click)="goBack(a.id)">Website before {{ a.createdAt | date: "medium" }}</button>
          }
        </div>
      }
    } @else {
      <p class="text-sm text-fg-muted" aria-live="polite">Loading the theme…</p>
    }
  `,
})
export class ThemeTab implements OnInit {
  protected readonly steps = inject(EditSteps);
  private readonly draft = inject(SiteDraftStore);
  private readonly dialog = inject(UiDialog);
  private readonly toast = inject(ToastService);
  protected readonly view = signal<ThemeView | null>(null);
  protected readonly loading = signal(false);
  protected readonly failure = signal<string | null>(null);
  protected readonly askAi = ASK_AI;
  protected readonly fixFirst = FIX_FIRST;

  protected readonly canApply = computed(() => this.draft.draft()?.canApply ?? false);
  protected readonly errors = computed(() => this.view()?.issues.some((i) => i.level === "error") ?? false);
  protected readonly back = computed(() =>
    this.canApply() ? (this.draft.draft()?.applied ?? []).slice(0, BACK_MAX) : [],
  );

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.view.set(await this.draft.theme());
      this.failure.set(null);
    } catch (err) {
      this.failure.set(apiErrorMessage(err, NOT_LOADED));
    } finally {
      this.loading.set(false);
    }
  }

  protected kb = (size: number) => (size < 1000 ? `${size} B` : `${(size / 1000).toFixed(1)} KB`);

  protected open(name: string): void {
    const text = this.view()?.theme?.code?.[name] ?? "";
    this.dialog.open<void, CodeFile>(CodeDialog, { name, text }, { sheet: false });
  }

  protected async apply(): Promise<void> {
    await this.steps.apply();
    await this.load();
  }

  protected async throwAway(): Promise<void> {
    await this.steps.throwAway("theme");
    await this.load();
  }

  protected async goBack(applied: string): Promise<void> {
    if (await this.steps.goBack(applied)) this.toast.show(BACK_DONE);
    await this.load();
  }
}
