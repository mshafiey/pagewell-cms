import type { CanDeactivateFn } from "@angular/router";

/** A screen that knows whether it holds words nobody saved yet. */
export type HoldsWork = { unsaved(): boolean };

/** Asks before a person leaves a screen with unsaved words. */
export const keepsUnsaved: CanDeactivateFn<HoldsWork> = (screen) =>
  !screen.unsaved() || confirm("Leave without saving? Your changes will be lost.");
