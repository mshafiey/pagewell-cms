import type { BusinessProfileView } from "@pagewell/schemas";
import type { Api } from "../core/api";

export const readBusiness = (api: Api) => api.get<BusinessProfileView>("business");

// Each answer names the draft the person saw (`draftUpdatedAt`): the server refuses it when the AI has
// saved a newer one since.
export const approveDraft = (api: Api, draftUpdatedAt: string) =>
  api.post<BusinessProfileView>("business/draft/approve", { draftUpdatedAt });

/** The draft is kept and goes back to the AI with the note. */
export const sendBackDraft = (api: Api, draftUpdatedAt: string, note: string) =>
  api.post<BusinessProfileView>("business/draft/send-back", { draftUpdatedAt, note });

export const discardDraft = (api: Api, draftUpdatedAt: string) =>
  api.post<BusinessProfileView>("business/draft/discard", { draftUpdatedAt });
