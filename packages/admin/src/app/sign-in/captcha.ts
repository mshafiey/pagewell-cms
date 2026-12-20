import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  type OnDestroy,
  type OnInit,
  output,
  signal,
  viewChild,
} from "@angular/core";
import { Api } from "../core/api";
import { loadTurnstile, NO_CAPTCHA, type TurnstileApi } from "../core/turnstile";

/**
 * The bot check of the sign-in forms. A site with a captcha site key shows the Turnstile widget and
 * emits its token ("" while there is none); a site without one emits the stand-in token at once.
 */
@Component({
  selector: "pw-captcha",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div #box></div>
    @if (failed()) { <p role="alert" class="error">The bot check did not load. Reload the page.</p> }
  `,
})
export class Captcha implements OnInit, OnDestroy {
  private readonly api = inject(Api);
  private readonly box = viewChild.required<ElementRef<HTMLElement>>("box");
  readonly token = output<string>();
  protected readonly failed = signal(false);
  private widget: { api: TurnstileApi; id: string } | null = null;

  async ngOnInit(): Promise<void> {
    try {
      const { captchaSiteKey } = await this.api.get<{ captchaSiteKey: string | null }>("auth/login-config");
      if (!captchaSiteKey) return this.token.emit(NO_CAPTCHA);
      const api = await loadTurnstile();
      const id = api.render(this.box().nativeElement, {
        sitekey: captchaSiteKey,
        callback: (token) => this.token.emit(token),
        "expired-callback": () => this.token.emit(""),
        "error-callback": () => this.token.emit(""),
      });
      this.widget = { api, id };
    } catch {
      this.failed.set(true);
    }
  }

  /** A token works once: after each try the widget gives a new one. */
  reset(): void {
    if (!this.widget) return;
    this.token.emit("");
    this.widget.api.reset(this.widget.id);
  }

  ngOnDestroy(): void {
    if (this.widget) this.widget.api.remove(this.widget.id);
  }
}
