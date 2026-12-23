import type { CreatePostInput, Post } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type PostList = { items: Post[]; nextCursor: string | null };

const path = (id: string) => `posts/${encodeURIComponent(id)}`;

/** Which posts a list has; an empty value does not count. */
export type PostFilter = Partial<
  Record<"status" | "ai" | "q" | "categoryId" | "authorId" | "locale", string>
>;

export function listPosts(api: Api, cursor?: string | null, filter: PostFilter = {}): Promise<PostList> {
  const query = Object.entries({ limit: "50", ...filter, cursor: cursor ?? "" }).filter(([, value]) => value);
  return api.get<PostList>(`posts?${new URLSearchParams(query)}`);
}

export const readPost = (api: Api, id: string) => api.get<Post>(path(id));

export const createPost = (api: Api, input: CreatePostInput) => api.post<Post>("posts", input);

/** Saves over the version this person opened; the server refuses when somebody changed it since. */
export const savePost = (api: Api, post: Post, input: CreatePostInput) =>
  api.put<Post>(path(post.id), { ...input, baseRevision: post.updatedAt });

/** Replaces the version this person opened; the server refuses when somebody changed it since. */
export const restoreVersion = (api: Api, post: Post, version: string) =>
  api.post<Post>(
    `${path(post.id)}/revisions/${encodeURIComponent(version)}/restore?baseRevision=${encodeURIComponent(post.updatedAt)}`,
  );
