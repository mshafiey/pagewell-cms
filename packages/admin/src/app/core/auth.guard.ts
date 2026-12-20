import { inject } from "@angular/core";
import { type CanActivateFn, Router } from "@angular/router";
import { Auth } from "./auth";

/** Lets signed-in people in; everyone else goes to sign in. */
export const signedIn: CanActivateFn = async () => {
  const auth = inject(Auth);
  // `inject` works only before the first `await`.
  const toLogin = inject(Router).createUrlTree(["/login"]);
  return auth.user() !== null || (await auth.check()) || toLogin;
};
