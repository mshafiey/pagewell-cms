import type { PresetId } from "@pagewell/schemas";
import type { IconName } from "../shared/ui/icon";
import type { Tint } from "../shared/ui/tile";

export type Template = { id: PresetId; label: string; icon: IconName; tint: Tint };

/** The sample sites of this core; only those listed in `view.presets` can be started. */
export const TEMPLATES: readonly Template[] = [
  { id: "company", label: "Company", icon: "building", tint: "indigo" },
  { id: "personal", label: "Personal", icon: "user", tint: "pink" },
];
