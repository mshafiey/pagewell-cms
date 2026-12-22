import type { ContentStatus, CreatePostInput, Locale, Post } from "@pagewell/schemas";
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

/** Moves the version this person sees to another state: `published` makes it live. */
export const movePost = (api: Api, post: Post, to: ContentStatus) =>
  api.post<Post>(`${path(post.id)}/transition`, { to, baseRevision: post.updatedAt });

/** The site's languages, the main one first. */
export async function readLocales(api: Api): Promise<Locale[]> {
  const { settings } = await api.get<{ settings: { locales: Locale[]; defaultLocale: Locale } }>("settings");
  return [settings.defaultLocale, ...settings.locales.filter((l) => l !== settings.defaultLocale)];
}
