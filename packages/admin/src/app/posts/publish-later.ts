import { ChangeDetectionStrategy, Component, input, output, signal } from "@angular/core";
import { atTime, localMinute } from "./publish-time";

/** Chooses when a post goes live by itself, in the time zone of this computer. */
@Component({
  selector: "pw-publish-later",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    summary {
      cursor: pointer;
    }
    .stack {
      margin-block-start: 0.6rem;
    }
  `,
  template: `
    <details>
      <summary>Publish later</summary>
      <div class="stack">
        <label class="field">Day and time ({{ zone }})
          <input type="datetime-local" [min]="soonest" [value]="time()" (input)="time.set($any($event.target).value)" (keydown.enter)="$event.preventDefault(); choose()" />
        </label>
        @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
        <button type="button" class="secondary" [disabled]="busy()" (click)="choose()">Publish at this time</button>
      </div>
    </details>
  `,
})
export class PublishLater {
  readonly busy = input(false);
  /** The time as the server takes it (UTC). */
  readonly chosen = output<string>();
  protected readonly zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  protected readonly soonest = localMinute(new Date());
  protected readonly time = signal("");
  protected readonly error = signal("");

  protected choose(): void {
    const at = atTime(this.time(), new Date());
    this.error.set(at ? "" : "Choose a day and time that has not passed.");
    if (at) this.chosen.emit(at);
  }
}
