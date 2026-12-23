import { ChangeDetectionStrategy, Component, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";

const STEPS = [
  { title: "Open your AI app", text: "Claude, ChatGPT or Gemini, connected to this site." },
  { title: 'Say "Set up my business"', text: "About 8 questions. Five minutes." },
  { title: "Come back here and approve", text: "Change anything you like first." },
];

/** Empty Business and voice (design `Main`): the AI sets it up; filling it in by hand is the quiet option. */
@Component({
  selector: "pw-business-empty",
  imports: [Button, Card, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section pwPanel class="grid max-w-2xl gap-4">
      <div>
        <h2 class="text-lg font-semibold">Tell your AI about your business</h2>
        <p class="text-fg-muted">Your AI asks you a few short questions, then writes this page for you. You check it before it is used.</p>
      </div>
      <ol class="grid gap-3">
        @for (s of steps; track s.title; let i = $index) {
          <li class="flex gap-3">
            <span class="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft font-semibold text-primary-soft-fg">{{ i + 1 }}</span>
            <span><b class="block">{{ s.title }}</b><small class="text-fg-muted">{{ s.text }}</small></span>
          </li>
        }
      </ol>
      <div class="flex flex-wrap items-center gap-2 rounded-lg bg-muted p-2 ps-3">
        <span class="grow font-medium">Set up my business</span>
        <button pwButton size="sm" variant="secondary" (click)="copy()">{{ copied() ? "Copied" : "Copy" }}</button>
      </div>
      @if (copyFailed()) {
        <p role="alert" class="text-sm text-danger">Your browser did not allow copying. Select the text and copy it by hand.</p>
      }
      <div class="flex flex-wrap gap-2">
        <a pwButton routerLink="/connect-ai">Connect your AI first</a>
        <button pwButton variant="ghost" (click)="manual.emit()">I'd rather fill it in myself</button>
      </div>
      <p class="text-sm text-fg-muted">Your AI uses this page to write posts and pages in your voice. It never changes your live site on its own.</p>
    </section>
  `,
})
export class BusinessEmpty {
  readonly manual = output<void>();
  protected readonly steps = STEPS;
  protected readonly copied = signal(false);
  protected readonly copyFailed = signal(false);

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText("Set up my business");
      this.copied.set(true);
      this.copyFailed.set(false);
    } catch {
      this.copied.set(false);
      this.copyFailed.set(true);
    }
  }
}
