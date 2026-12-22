import type { PresetId, SandboxView } from "@pagewell/schemas";
import type { Api } from "../core/api";

export const readSample = (api: Api) => api.get<SandboxView>("sandbox");

/** Puts a sample site on the empty site, or in place of the sample that is on. */
export const loadSample = (api: Api, preset: PresetId, active: boolean) =>
  api.post<SandboxView>(`sandbox/${active ? "switch" : "start"}`, { preset });

/** Removes the sample, and with it all content on the site. */
export const stopSample = (api: Api) => api.post<SandboxView>("sandbox/stop");
