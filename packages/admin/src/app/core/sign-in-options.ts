import { Injectable, inject } from "@angular/core";
import type { LoginConfig } from "@pagewell/schemas";
import { Api } from "./api";

/** What this site offers on its sign-in screens (`GET auth/login-config`), asked once. */
@Injectable({ providedIn: "root" })
export class SignInOptions {
  private readonly api = inject(Api);
  private asked: Promise<LoginConfig> | null = null;

  /** A failed request can be tried again. */
  get(): Promise<LoginConfig> {
    this.asked ??= this.api.get<LoginConfig>("auth/login-config").catch((err: unknown) => {
      this.asked = null;
      throw err;
    });
    return this.asked;
  }
}
