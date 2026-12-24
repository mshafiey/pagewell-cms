import { inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";
import { Auth } from "./auth";
import { safeReturnUrl } from "./return-url";

/** Sends people whose role may not use a settings screen to the list of the ones they may; the server checks every call. */
export const onlyFor =
  (may: (role: string | undefined) => boolean): CanActivateFn =>
  () =>
    may(inject(Auth).user()?.role) || inject(Router).createUrlTree(["/settings"]);

/** For the pages of one-time links: anybody may open them, and they then know who is signed in here (`SignedInNote`). */
export const knowsWho: CanActivateFn = async () => {
  await inject(Auth)
    .check()
    .catch(() => false);
  return true;
};

/** Lets signed-in people in, also while the server is too busy to say who they are; everyone else goes to sign in, and comes back only to the consent page. */
export const signedIn: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  // `inject` works only before the first `await`.
  const next = safeReturnUrl(state.url);
  const toLogin = inject(Router).createUrlTree(["/login"], { queryParams: next ? { next } : {} });
  return (await auth.arrive()) || toLogin;
};
