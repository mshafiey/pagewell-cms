import type { OAuthConsentPreview } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** The authorization request exactly as the AI app sent it in the page address. The server checks it. */
export type ConsentRequest = Record<string, string>;

/** Who asks and where the answer goes. Fails when the request is not valid. */
export const previewConsent = (api: Api, request: ConsentRequest) =>
  api.get<OAuthConsentPreview>(`oauth/authorize?${new URLSearchParams(request)}`);

/** Sends the answer; returns the AI app's address to go back to (with the code, or the refusal). */
export const decideConsent = async (api: Api, request: ConsentRequest, approve: boolean) =>
  (await api.post<{ redirectTo: string }>("oauth/authorize", { ...request, approve })).redirectTo;
