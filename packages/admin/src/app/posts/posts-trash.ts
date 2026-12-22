import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Post } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { deletePost, emptyTrash, listTrash, restorePost } from "./posts.api";

/** The posts in the trash: put one back, or delete it for good. */
@Component({
  selector: "pw-posts-trash",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    ul {
      list-style: none;
      padding-inline-start: 0;
    }
    li {
      padding-block: 0.5rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <p><a routerLink="/posts">← Posts</a></p>
    <h1>Trash</h1>
    <p class="muted">A post here is deleted for good after about 30 days.</p>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
    @if (posts(); as all) {
      <ul class="card">
        @for (post of all; track post.id) {
          <li [attr.aria-label]="title(post)">
            <span dir="auto">{{ title(post) }}</span>
            <div class="row">
              <button type="button" class="secondary" [attr.aria-label]="'Put back: ' + title(post)" [disabled]="busy()" (click)="putBack(post)">Put back</button>
              <button type="button" class="secondary" [attr.aria-label]="'Delete for good: ' + title(post)" [disabled]="busy()" (click)="remove(post)">Delete for good</button>
            </div>
          </li>
        } @empty {
          <li class="muted">{{ next() ? "More posts wait in the trash." : "The trash is empty." }}</li>
        }
      </ul>
      <div class="row">
        @if (next()) { <button type="button" class="secondary" [disabled]="busy()" (click)="more()">Show more</button> }
        @if (all.length || next()) { <button type="button" class="secondary" [disabled]="busy()" (click)="empty()">Empty the trash</button> }
      </div>
    } @else if (!error()) {
      <p class="muted">Loading…</p>
    }
  `,
})
export class PostsTrash {
  private readonly api = inject(Api);
  protected readonly posts = signal<Post[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");
  protected readonly title = (post: Post) => post.translations[0]?.title ?? "";

  constructor() {
    void this.more();
  }

  protected more(): Promise<void> {
    return this.run(async () => {
      const list = await listTrash(this.api, this.next());
      this.posts.update((old) => [...(old ?? []), ...list.items]);
      this.next.set(list.nextCursor);
    }, "Could not load the trash.");
  }

  protected putBack(post: Post): Promise<void> {
    return this.run(async () => {
      await restorePost(this.api, post.id);
      this.leaves(post, `Back in your posts: ${this.title(post)}`);
    }, "Could not put the post back.");
  }

  protected async remove(post: Post): Promise<void> {
    if (!confirm(`Delete "${this.title(post)}" for good? Nobody can bring it back.`)) return;
    await this.run(async () => {
      await deletePost(this.api, post.id);
      this.leaves(post, `Deleted for good: ${this.title(post)}`);
    }, "Could not delete the post.");
  }

  protected async empty(): Promise<void> {
    if (!confirm("Delete every post in the trash for good? Nobody can bring them back.")) return;
    await this.run(async () => {
      await emptyTrash(this.api);
      this.posts.set([]);
      this.next.set(null);
      this.notice.set("The trash is empty now.");
    }, "Could not empty the trash.");
  }

  private leaves(post: Post, notice: string): void {
    this.posts.update((all) => all?.filter((p) => p.id !== post.id) ?? null);
    this.notice.set(notice);
  }

  private async run(action: () => Promise<void>, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      await action();
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.busy.set(false);
    }
  }
}
