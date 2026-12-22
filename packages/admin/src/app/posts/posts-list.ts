import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { Post } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { localeName } from "../core/locale-name";
import { STATUS_LABEL } from "../core/status";
import { listPosts } from "./posts.api";

/** Every post of the site with its state, the last changed first; a post opens in the editor. */
@Component({
  selector: "pw-posts-list",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    table {
      inline-size: 100%;
      border-collapse: collapse;
    }
    th,
    td {
      text-align: start;
      padding-block: 0.5rem;
      padding-inline-end: 1rem;
      border-block-end: 1px solid var(--border);
    }
  `,
  template: `
    <h1>Posts</h1>
    <p><a routerLink="/posts/new">Write a new post</a></p>
    @if (error()) {
      <p role="alert" class="error">{{ error() }}</p>
    } @else if (posts() === null) {
      <p class="muted">Loading…</p>
    } @else if (posts()?.length === 0) {
      <p class="muted">This site has no posts yet.</p>
    } @else {
      <table class="card">
        <thead><tr><th>Title</th><th>State</th><th>Languages</th></tr></thead>
        <tbody>
          @for (post of posts(); track post.id) {
            <tr>
              <td><a dir="auto" [routerLink]="['/posts', post.id]">{{ post.translations[0]?.title }}</a></td>
              <td>{{ status[post.status] }}</td>
              <td>{{ languages(post) }}</td>
            </tr>
          }
        </tbody>
      </table>
      @if (next()) { <button type="button" class="secondary" (click)="load()">Show more</button> }
    }
  `,
})
export class PostsList {
  private readonly api = inject(Api);
  protected readonly status = STATUS_LABEL;
  protected readonly posts = signal<Post[] | null>(null);
  protected readonly next = signal<string | null>(null);
  protected readonly error = signal("");

  constructor() {
    void this.load();
  }

  protected languages(post: Post): string {
    return post.translations.map((t) => localeName(t.locale)).join(", ");
  }

  protected async load(): Promise<void> {
    try {
      const list = await listPosts(this.api, this.next());
      this.posts.update((old) => [...(old ?? []), ...list.items]);
      this.next.set(list.nextCursor);
    } catch (err) {
      this.error.set(errorMessage(err, "Could not load the posts."));
    }
  }
}
