import type { CreatePostInput, Post } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type PostList = { items: Post[]; nextCursor: string | null };

const path = (id: string) => `posts/${encodeURIComponent(id)}`;

export const listPosts = (api: Api, cursor?: string | null) =>
  api.get<PostList>(`posts?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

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
