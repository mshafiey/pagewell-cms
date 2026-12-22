import type { Api } from "../core/api";

/** The site's one signed webhook as the server shows it: never its secret (ADR 0063). */
export type WebhookView = { url: string; host: string; updatedAt: string };
/** The answer of a set or a rotation: the only time the server sends the secret. */
export type WebhookSecret = { url: string; host: string; secret: string };

export const readWebhook = async (api: Api): Promise<WebhookView | null> =>
  (await api.get<{ webhook: WebhookView | null }>("webhook")).webhook;

/** Sets or moves the webhook. Every set makes a new secret, also for the same address. */
export const setWebhook = (api: Api, url: string) => api.put<WebhookSecret>("webhook", { url });

export const rotateWebhookSecret = (api: Api) => api.post<WebhookSecret>("webhook/rotate");

export const removeWebhook = (api: Api) => api.delete<void>("webhook");

/** Only owners and admins manage settings; the server checks it again on every call. */
export const mayManageWebhook = (role: string | undefined): boolean => role === "owner" || role === "admin";
