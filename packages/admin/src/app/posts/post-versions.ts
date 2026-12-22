import { ChangeDetectionStrategy, Component, effect, inject, input, output, signal } from "@angular/core";
import type { Post, PostRevision } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { listVersions } from "./posts.api";

/** The older versions the server kept of a post: one can be brought back, and that can be undone the same way. */
@Component({
  selector: "pw-post-versions",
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
          <p class="muted">Each is the post as it was before a change. Bringing one back replaces the words, photos, category and tags.</p>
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
export class PostVersions {
  private readonly api = inject(Api);
  readonly post = input.required<Post>();
  /** Words on the screen that are not saved: bringing back a version would lose them. */
  readonly unsaved = input(false);
  /** The editor saves or changes the post now. */
  readonly busy = input(false);
  /** The version the person wants back; the editor brings it back, as it holds the words on the screen. */
  readonly chosen = output<PostRevision>();
  protected readonly opened = signal(false);
  protected readonly versions = signal<PostRevision[] | null>(null);
  protected readonly error = signal("");
  protected readonly when = (iso: string) => new Date(iso).toLocaleString(document.documentElement.lang);

  constructor() {
    // Every save keeps one more version: an open list follows the post.
    effect(() => {
      if (this.opened()) void this.load(this.post());
    });
  }

  protected choose(version: PostRevision): void {
    const { status } = this.post();
    const warnings = [
      status === "published" && "Visitors see it at once.",
      status === "scheduled" && "It goes live at the set time.",
      this.unsaved() && "Your unsaved changes will be lost.",
    ].filter(Boolean);
    if (warnings.length && !confirm(`Bring back this version? ${warnings.join(" ")}`)) return;
    this.chosen.emit(version);
  }

  private async load(post: Post): Promise<void> {
    this.error.set("");
    try {
      const versions = await listVersions(this.api, post.id);
      if (post === this.post()) this.versions.set(versions);
    } catch (err) {
      if (post === this.post()) this.error.set(errorMessage(err, "Could not load the older versions."));
    }
  }
}
