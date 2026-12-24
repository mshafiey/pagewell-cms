import type { PresetId, SandboxView } from "@pagewell/schemas";
import type { Api } from "../core/api";

/** The state after a change, or after a refused one with its `error` (null when it could not be read). */
export type SampleAnswer = { view: SandboxView | null; error?: unknown };

export const readSample = (api: Api) => api.get<SandboxView>("sandbox");

/** Fills an empty site with a sample. */
export const startSample = (api: Api, preset: PresetId) => api.post<SandboxView>("sandbox/start", { preset });

/** Puts a sample site in place of the sample that is on. */
export const loadSample = (api: Api, preset: PresetId) => api.post<SandboxView>("sandbox/switch", { preset });

/** Removes the sample, and with it all content on the site. */
export const stopSample = (api: Api) => api.post<SandboxView>("sandbox/stop");

/** Runs a change. Refused (somebody was faster): reads the state again, so the screen shows what is true now. */
export async function changeSample(api: Api, change: () => Promise<SandboxView>): Promise<SampleAnswer> {
  try {
    return { view: await change() };
  } catch (error) {
    return { view: await readSample(api).catch(() => null), error };
  }
}
