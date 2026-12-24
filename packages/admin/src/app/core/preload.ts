import { Injectable } from "@angular/core";
import type { PreloadingStrategy, Route } from "@angular/router";
import { catchError, EMPTY, type Observable, switchMap, timer } from "rxjs";

/** The first screen's own files and data go first. */
const AFTER_MS = 500;

type Connection = { saveData?: boolean };
const connection = (): Connection | undefined =>
  (globalThis.navigator as { connection?: Connection } | undefined)?.connection;

/**
 * Loads the code of every other screen soon after the first one shows, so a click in the menu does not
 * wait for it. Not for people who asked their browser to save data. A failed load is tried again on the click.
 */
@Injectable({ providedIn: "root" })
export class PreloadScreens implements PreloadingStrategy {
  preload(_route: Route, load: () => Observable<unknown>): Observable<unknown> {
    if (connection()?.saveData) return EMPTY;
    return timer(AFTER_MS).pipe(
      switchMap(load),
      catchError(() => EMPTY),
    );
  }
}
