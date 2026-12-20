import type { Deps } from "../deps.js";
import { AppError } from "../errors.js";
import { getSettings } from "../modules/settings/settings.service.js";
import { isPluginOn } from "./state.js";

/** Admin side: the cached settings (no query on a hit). */
export async function pluginIsOn(deps: Deps, id: string): Promise<boolean> {
  return isPluginOn((await getSettings(deps)).settings.plugins, id);
}

/** An off plugin has no routes: they answer like a path that does not exist. */
export const offPluginRoute = () => new AppError("not_found", "Not found");
