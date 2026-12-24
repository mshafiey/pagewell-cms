import { Injectable, inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";
import { Api } from "../../core/api";
import { Auth } from "../../core/auth";
import { readSample } from "../../sample/sample.api";

/** Set when the owner skips the setup: then it is not offered by itself again in this browser. */
const SEEN_KEY = "pw.setup.seen";

/** A site that has content is not new again, so the server is asked only until it says so. */
@Injectable({ providedIn: "root" })
class Known {
  hasContent = false;
}

/** The owner of a site with no content and no sample (the setup is only for them). */
async function isNewSite(): Promise<boolean> {
  if (inject(Auth).user()?.role !== "owner") return false;
  const known = inject(Known);
  if (known.hasContent) return false;
  const view = await readSample(inject(Api)).catch(() => null);
  known.hasContent = view?.canStart === false && !view.active; // a sample can be turned off
  return view?.canStart === true;
}

/** Storage can be off (private mode): then the setup is simply offered again. */
function setupSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function markSetupSeen(): void {
  try {
    localStorage.setItem(SEEN_KEY, "1");
  } catch {
    // Not stored: the setup is offered again next time.
  }
}

/** "Your site": a new site's owner goes to the setup until they finish or skip it. */
export const firstVisitGuard: CanActivateFn = async () => {
  const router = inject(Router);
  if (setupSeen()) return true;
  return (await isNewSite()) ? router.createUrlTree(["/welcome"]) : true;
};

/** The setup itself: only for a new site; everyone else goes to "Your site". */
export const newSiteGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await isNewSite()) || router.createUrlTree(["/"]);
};
