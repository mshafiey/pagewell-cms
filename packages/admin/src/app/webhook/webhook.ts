import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Api, ApiError, errorMessage } from "../core/api";
import { dateAndTime } from "../core/dates";
import {
  readWebhook,
  removeWebhook,
  rotateWebhookSecret,
  setWebhook,
  type WebhookSecret,
  type WebhookView,
} from "./webhook.api";

/** The actions that stop the current secret at once, so each asks a second time. */
type Confirm = "rotate" | "remove" | "change";

/**
 * The site's one signed webhook (ADR 0063): set or change its address, make a new secret, remove it.
 * The secret is shown once, right after a set or a rotation, and is gone when the person leaves.
 */
@Component({
  selector: "pw-webhook",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .address {
      overflow-wrap: anywhere;
    }
    section {
      margin-block-end: 1.5rem;
    }
  `,
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Webhook</h1>
    <p class="muted">Tells one other system when a post, page or app item goes live, changes while live
      or leaves the site. Each message is signed, so the other system can check that it is from here.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (secret(); as value) {
      <section class="card stack" aria-labelledby="secret-title">
        <h2 id="secret-title">Signing secret</h2>
        <label class="field">Copy this secret to the other system now. It is shown only once.
          <input readonly dir="ltr" autocomplete="off" [value]="value" (focus)="$any($event.target).select()" />
        </label>
        <div class="row">
          <button type="button" class="secondary" (click)="copy(value)">Copy secret</button>
          <button type="button" (click)="secret.set('')">I saved it</button>
        </div>
      </section>
    } @else if (loaded()) {
      @if (hook(); as set) {
        <section class="card stack" aria-labelledby="current-title">
          <h2 id="current-title">Current webhook</h2>
          <p>Messages go to <strong class="address" dir="ltr">{{ set.url }}</strong></p>
          <p class="muted">Last changed <time [attr.datetime]="set.updatedAt">{{ when(set.updatedAt) }}</time></p>
          @switch (confirm()) {
            @case ("rotate") {
              <p>The old secret stops working at once. Messages fail the check until the other system has the new one.</p>
              <div class="row">
                <button type="button" [disabled]="busy()" (click)="rotate()">Yes, make a new secret</button>
                <button type="button" class="secondary" (click)="confirm.set(null)">Cancel</button>
              </div>
            }
            @case ("remove") {
              <p>The other system gets no more messages, also not the ones still waiting.</p>
              <div class="row">
                <button type="button" [disabled]="busy()" (click)="remove()">Yes, remove the webhook</button>
                <button type="button" class="secondary" (click)="confirm.set(null)">Cancel</button>
              </div>
            }
            @default {
              <div class="row">
                <button type="button" class="secondary" (click)="confirm.set('rotate')">New secret</button>
                <button type="button" class="secondary" (click)="confirm.set('remove')">Remove</button>
              </div>
            }
          }
        </section>
      }
      <form class="stack" (submit)="$event.preventDefault(); hook() ? confirm.set('change') : save()">
        <label class="field">{{ hook() ? "New address" : "Address" }}
          <input type="url" dir="ltr" required maxlength="2000" placeholder="https://example.com/hooks/pagewell"
            [value]="url()" (input)="url.set($any($event.target).value)" />
        </label>
        <p class="muted">A full https address on the internet. Every save makes a new secret.</p>
        @if (confirm() === "change") {
          <p>The current secret stops working at once, and you get a new one to copy.</p>
          <div class="row">
            <button type="button" [disabled]="busy()" (click)="save()">Yes, change the address</button>
            <button type="button" class="secondary" (click)="confirm.set(null)">Cancel</button>
          </div>
        } @else {
          <button type="submit" [disabled]="busy() || !url().trim()">{{ hook() ? "Change address" : "Set webhook" }}</button>
        }
      </form>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class Webhook implements OnInit {
  private readonly api = inject(Api);
  protected readonly loaded = signal(false);
  protected readonly hook = signal<WebhookView | null>(null);
  protected readonly url = signal("");
  /** Only in this signal, never in storage or the address bar. */
  protected readonly secret = signal("");
  protected readonly confirm = signal<Confirm | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  protected readonly when = dateAndTime;

  ngOnInit(): void {
    void this.run(async () => {
      this.hook.set(await readWebhook(this.api));
      this.loaded.set(true);
    }, "Could not load the webhook.");
  }

  protected save(): Promise<void> {
    return this.run(async () => {
      this.reveal(await setWebhook(this.api, this.url()));
      this.url.set("");
      this.notice.set("The webhook is set.");
    }, "Could not set the webhook.");
  }

  protected rotate(): Promise<void> {
    return this.run(async () => {
      this.reveal(await rotateWebhookSecret(this.api));
      this.notice.set("The new secret is ready. The old one no longer works.");
    }, "Could not make a new secret.");
  }

  protected remove(): Promise<void> {
    return this.run(async () => {
      await removeWebhook(this.api);
      this.hook.set(null);
      this.notice.set("The webhook is removed.");
    }, "Could not remove the webhook.");
  }

  protected async copy(value: string): Promise<void> {
    this.notice.set("");
    this.error.set("");
    try {
      await navigator.clipboard.writeText(value);
      this.notice.set("Secret copied.");
    } catch {
      this.error.set("Could not copy. Select the secret and copy it by hand.");
    }
  }

  /** Uses the answer itself, not a second read: a failed read must not look like a failed change. */
  private reveal({ url, host, secret }: WebhookSecret): void {
    this.secret.set(secret);
    this.hook.set({ url, host, updatedAt: new Date().toISOString() });
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
    } catch (err) {
      // Removed in another tab meanwhile: stop showing it.
      if (err instanceof ApiError && err.status === 404) this.hook.set(null);
      this.error.set(errorMessage(err, failure));
    } finally {
      this.confirm.set(null);
      this.busy.set(false);
    }
  }
}
