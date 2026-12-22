import type { CreateRedirectInput, Redirect } from "@pagewell/schemas";
import type { Api } from "../core/api";

export type RedirectList = { items: Redirect[]; nextCursor: string | null };

export const listRedirects = (api: Api, cursor?: string | null) =>
  api.get<RedirectList>(`redirects?limit=50${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`);

export const createRedirect = (api: Api, input: CreateRedirectInput) =>
  api.post<Redirect>("redirects", input);

/** Sends the old address somewhere else; the old address itself never changes. */
export const changeRedirect = (api: Api, id: string, to: string) =>
  api.put<Redirect>(`redirects/${encodeURIComponent(id)}`, { to });

export const deleteRedirect = (api: Api, id: string) =>
  api.delete<void>(`redirects/${encodeURIComponent(id)}`);
