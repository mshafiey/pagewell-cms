import { Injectable, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import { Api, ApiError } from "./api";

export type CurrentUser = { userId: string; username: string; email: string | null; role: string };

type LoginResult = { status: "signed_in"; userId: string } | { status: "two_factor"; ticket: string };

export type SetupInput = { token: string; username: string; displayName: string; password: string };

/**
 * The bot check token. The admin has no captcha widget yet, so it sends a stand-in that only a site
 * without a captcha (local and Node sites in development) accepts.
 */
const NO_CAPTCHA = "none";

/** Who is signed in. The session cookie is the truth; this mirrors `GET auth/me`. */
@Injectable({ providedIn: "root" })
export class Auth {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly user = signal<CurrentUser | null>(null);
  /** Set after the password when the account has a second factor: the signed ticket. */
  readonly ticket = signal<string | null>(null);

  constructor() {
    this.api.onUnauthorized = () => {
      if (this.user()) this.expire();
    };
  }

  /** True when a session exists. Only a 401 means "not signed in"; other errors are thrown. */
  async check(): Promise<boolean> {
    try {
      this.user.set(await this.api.get<CurrentUser>("auth/me"));
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return false;
      throw err;
    }
  }

  /** True = signed in. False = the second factor is needed (`ticket` is set). */
  async login(login: string, password: string): Promise<boolean> {
    const result = await this.api.post<LoginResult>("auth/login", {
      login,
      password,
      captchaToken: NO_CAPTCHA,
    });
    if (result.status === "two_factor") {
      this.ticket.set(result.ticket);
      return false;
    }
    return this.confirmed();
  }

  async loginWithCode(code: string): Promise<boolean> {
    await this.api.post("auth/totp/login", { code, ticket: this.ticket() });
    this.ticket.set(null);
    return this.confirmed();
  }

  /** Makes the first owner from the setup link and signs in. Returns the recovery codes, shown once. */
  async setup(input: SetupInput): Promise<string[]> {
    const { recoveryCodes } = await this.api.post<{ recoveryCodes: string[] }>("auth/setup", input);
    await this.confirmed();
    return recoveryCodes;
  }

  /** A new password with a recovery code. Returns how many codes are left, or false for the second factor. */
  async recover(login: string, code: string, password: string): Promise<number | false> {
    const body = { login, code, password, captchaToken: NO_CAPTCHA };
    const result = await this.api.post<LoginResult & { codesLeft: number }>("auth/recovery", body);
    if (result.status === "two_factor") {
      this.ticket.set(result.ticket);
      return false;
    }
    await this.confirmed();
    return result.codesLeft;
  }

  async signOut(): Promise<void> {
    await this.api.post("auth/logout");
    this.expire();
  }

  /** Forget the person and go to sign in (sign out, or the session ended). */
  expire(): void {
    this.user.set(null);
    this.ticket.set(null);
    void this.router.navigateByUrl("/login");
  }

  /** After a sign-in step the session must really exist. */
  private async confirmed(): Promise<boolean> {
    if (!(await this.check())) throw new Error("No session");
    return true;
  }
}
