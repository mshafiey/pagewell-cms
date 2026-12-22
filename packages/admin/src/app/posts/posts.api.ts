import type { ContentStatus, CreatePostInput, Post } from "@pagewell/schemas";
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

/** `publishAt` goes with `scheduled` only: the time the post goes live by itself. */
export type PostMove = { to: ContentStatus; publishAt?: string };

/** Moves the version this person sees to another state: `published` makes it live. */
export const movePost = (api: Api, post: Post, { to, publishAt }: PostMove) =>
  api.post<Post>(`${path(post.id)}/transition`, { to, publishAt, baseRevision: post.updatedAt });
