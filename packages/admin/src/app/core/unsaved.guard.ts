import { inject } from "@angular/core";
import type { CanDeactivateFn } from "@angular/router";
import { Auth } from "./auth";

/** A screen that knows whether it holds words nobody saved yet. */
export type HoldsWork = { unsaved(): boolean };

/**
 * Asks before a person leaves a screen with unsaved words. Not when the session ended: nothing can be saved
 * any more, and the screen must not stay open.
 */
export const keepsUnsaved: CanDeactivateFn<HoldsWork> = (screen) =>
  inject(Auth).user() === null ||
  !screen.unsaved() ||
  confirm("Leave without saving? Your changes will be lost.");
