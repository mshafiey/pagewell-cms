import { inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";
import { Auth } from "./auth";
import { safeReturnUrl } from "./return-url";

/** Lets signed-in people in; everyone else goes to sign in, and comes back only to the consent page. */
export const signedIn: CanActivateFn = async (_route, state) => {
  const auth = inject(Auth);
  // `inject` works only before the first `await`.
  const next = safeReturnUrl(state.url);
  const toLogin = inject(Router).createUrlTree(["/login"], { queryParams: next ? { next } : {} });
  return auth.user() !== null || (await auth.check()) || toLogin;
};
