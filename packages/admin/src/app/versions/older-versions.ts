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
import type { PostRevision } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";

/** The older versions the server kept of a post or an app's item: one can be brought back, and that can be undone the same way. */
@Component({
  selector: "pw-older-versions",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    summary {
      cursor: pointer;
    }
    ul {
      list-style: none;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.3rem;
    }
  `,
  template: `
    <details (toggle)="opened.set($any($event.target).open)">
      <summary>Older versions</summary>
      @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
      @if (versions(); as all) {
        @if (all.length) {
          <p class="muted">{{ about() }}</p>
        }
        <ul>
          @for (version of all; track version.id) {
            <li class="row">
              <span [id]="'version-' + version.id">Before the change of {{ when(version.createdAt) }}{{ version.viaAi ? ", made by an AI assistant" : "" }}</span>
              <button type="button" class="secondary" [disabled]="busy()" [attr.aria-describedby]="'version-' + version.id" (click)="choose(version)">Bring back</button>
            </li>
          } @empty {
            <li class="muted">No older versions yet.</li>
          }
        </ul>
      }
    </details>
  `,
})
export class OlderVersions {
  private readonly api = inject(Api);
  /** The entry's address in the admin API, e.g. `posts/<id>`. */
  readonly path = input.required<string>();
  /** The entry's `updatedAt`: an open list is read again when it changes. */
  readonly updatedAt = input.required<string>();
  /** What a version is and what bringing it back replaces. */
  readonly about = input.required<string>();
  /** What visitors notice when a version comes back; empty when nothing. */
  readonly warning = input("");
  /** Words on the screen that are not saved: bringing back a version would lose them. */
  readonly unsaved = input(false);
  /** The editor saves or changes the post now. */
  readonly busy = input(false);
  /** The version the person wants back; the editor brings it back, as it holds the words on the screen. */
  readonly chosen = output<PostRevision>();
  private readonly entry = computed(() => ({ path: this.path(), updatedAt: this.updatedAt() }));
  protected readonly opened = signal(false);
  protected readonly versions = signal<PostRevision[] | null>(null);
  protected readonly error = signal("");
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);

  constructor() {
    // Every save keeps one more version: an open list follows the entry.
    effect(() => {
      if (this.opened()) void this.load(this.entry());
    });
  }

  protected choose(version: PostRevision): void {
    const warnings = [this.warning(), this.unsaved() && "Your unsaved changes will be lost."].filter(Boolean);
    if (warnings.length && !confirm(`Bring back this version? ${warnings.join(" ")}`)) return;
    this.chosen.emit(version);
  }

  private async load(entry: { path: string }): Promise<void> {
    this.error.set("");
    try {
      const versions = await this.api.get<PostRevision[]>(`${entry.path}/revisions`);
      if (entry === this.entry()) this.versions.set(versions);
    } catch (err) {
      if (entry === this.entry()) this.error.set(errorMessage(err, "Could not load the older versions."));
    }
  }
}
