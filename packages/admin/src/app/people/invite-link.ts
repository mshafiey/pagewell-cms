import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import type { Invite } from "./people.api";

/** The link with which a person chooses their password, to pass on by hand. */
@Component({
  selector: "pw-invite-link",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
  `,
  template: `
    <div class="card stack" role="status">
      <h2>Send this link to <bdi>{{ name() }}</bdi></h2>
      <p>With it they choose their password. It works once, until {{ when(invite().expiresAt) }}.
        Give it only to them: whoever opens it first gets in.
        @if (invite().emailed) { We also sent it to their email. }</p>
      <label class="field">Link
        <input readonly dir="ltr" [value]="invite().url" (focus)="$any($event.target).select()" />
      </label>
      <div class="row">
        <button type="button" (click)="copy()">{{ copied() ? "Copied" : "Copy the link" }}</button>
        <button type="button" class="secondary" (click)="done.emit()">Done</button>
      </div>
      @if (failed()) { <p class="error">Could not copy. Select the link and copy it by hand.</p> }
    </div>
  `,
})
export class InviteLink {
  readonly name = input.required<string>();
  readonly invite = input.required<Invite>();
  readonly done = output();
  protected readonly copied = signal(false);
  protected readonly failed = signal(false);
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.invite().url);
      this.copied.set(true);
    } catch {
      this.failed.set(true);
    }
  }
}
