import type { BusinessProfile, BusinessProfileView } from "@pagewell/schemas";
import type { Api } from "../core/api";

export const readBusiness = (api: Api) => api.get<BusinessProfileView>("business");

// Each answer names the draft the person saw (`draftUpdatedAt`): the server refuses it when the AI has
// saved a newer one since.
export const approveDraft = (api: Api, draftUpdatedAt: string) =>
  api.post<BusinessProfileView>("business/draft/approve", { draftUpdatedAt });

/** The draft is kept and goes back to the AI with the note. */
export const sendBackDraft = (api: Api, draftUpdatedAt: string, note: string) =>
  api.post<BusinessProfileView>("business/draft/send-back", { draftUpdatedAt, note });

/** Changes only the parts in `part` of the draft; it still waits for an answer. */
export const editDraft = (api: Api, draftUpdatedAt: string, part: BusinessProfile) =>
  api.put<BusinessProfileView>("business/draft", { draftUpdatedAt, part });

/** Replaces the whole live profile. */
export const saveLive = (api: Api, profile: BusinessProfile) =>
  api.put<BusinessProfileView>("business", profile);

export const discardDraft = (api: Api, draftUpdatedAt: string) =>
  api.post<BusinessProfileView>("business/draft/discard", { draftUpdatedAt });
