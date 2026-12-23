import { inject } from "@angular/core";
import type { CanDeactivateFn } from "@angular/router";
import { Auth } from "./auth";

/** A screen that knows whether it holds words nobody saved yet. */
export type HoldsWork = { unsaved(): boolean };

/** True when nothing would be lost, or the person agrees to lose it. */
export const leaveWork = (screen: HoldsWork): boolean =>
  !screen.unsaved() || confirm("Leave without saving? Your changes will be lost.");

/**
 * Asks before a person leaves a screen with unsaved words. Not when the session ended: nothing can be saved
 * any more, and the screen must not stay open.
 */
export const keepsUnsaved: CanDeactivateFn<HoldsWork> = (screen) =>
  inject(Auth).user() === null || leaveWork(screen);
