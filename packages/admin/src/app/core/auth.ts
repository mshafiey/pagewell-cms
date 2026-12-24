import { Injectable, inject, signal } from "@angular/core";
import { Router } from "@angular/router";
import type { SecondFactor } from "@pagewell/schemas";
import { Api, ApiError } from "./api";

export type CurrentUser = { userId: string; username: string; email: string | null; role: string };

type LoginResult =
  { status: "signed_in"; userId: string } | { status: "two_factor"; ticket: string; methods: SecondFactor[] };

export type SetupInput = {
  token: string;
  username: string;
  displayName: string;
  password: string;
  email?: string;
};

const RETRY_MS = 1000;

/** 429, 5xx or no answer at all (offline): the server is busy, the session may still be fine. */
const isBusy = (err: unknown): boolean =>
  err instanceof ApiError ? err.status === 429 || err.status >= 500 : err instanceof TypeError;

/** Who is signed in. The session cookie is the truth; this mirrors `GET auth/me`. */
@Injectable({ providedIn: "root" })
export class Auth {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  readonly user = signal<CurrentUser | null>(null);
  /** Set after the password when the account has a second factor: the signed ticket. */
  readonly ticket = signal<string | null>(null);
  /** The second factors this account has, set with the ticket. */
  readonly methods = signal<SecondFactor[]>([]);

  /** The server could not say who is signed in when the app opened: the frame says so. */
  readonly busy = signal(false);

  private rechecking = false;
  /** Who used this open page before, also after they signed out. */
  private last: string | null = null;

  constructor() {
    this.api.onUnauthorized = () => {
      if ((this.user() || this.busy()) && !this.rechecking) void this.recheck();
    };
  }

  /** True when a session exists. Only a 401 means "not signed in"; other errors are thrown. */
  async check(): Promise<boolean> {
    try {
      const me = await this.api.get<CurrentUser>("auth/me");
      if (this.last && this.last !== me.userId) return this.startOver();
      this.last = me.userId;
      this.user.set(me);
      this.busy.set(false);
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return false;
      throw err;
    }
  }

  /**
   * The check when the app opens. A busy or offline server keeps the person in, without a name, after one
   * retry: `busy` is then set. The server still checks every call.
   */
  async arrive(): Promise<boolean> {
    if (this.user() || this.busy()) return true;
    const again = async (err: unknown) => {
      if (!isBusy(err)) throw err;
      await new Promise((done) => setTimeout(done, RETRY_MS));
      return this.check();
    };
    try {
      return await this.check().catch(again);
    } catch (err) {
      if (!isBusy(err)) throw err;
      this.busy.set(true);
      return true;
    }
  }

  /**
   * Somebody else signed in: the screens still hold what they read for the last person, so the page loads
   * again and forgets it all. Never answers, so nothing is drawn for the new person before that.
   */
  private startOver(): Promise<never> {
    this.user.set(null);
    location.assign(document.baseURI);
    return new Promise(() => {});
  }

  /** True = signed in. False = the second factor is needed (`ticket` is set). `captchaToken`: from `pw-captcha`. */
  async login(login: string, password: string, captchaToken: string): Promise<boolean> {
    return this.passed(await this.api.post<LoginResult>("auth/login", { login, password, captchaToken }));
  }

  /** A link's token as the first factor, sent to the address of its kind. False = the second factor is needed. */
  async useLink(path: string, proof: { token: string; password?: string }): Promise<boolean> {
    return this.passed(await this.api.post<LoginResult>(path, proof));
  }

  /** Asks for a link by email. The answer is the same for every address. */
  async requestEmail(kind: "link" | "password/forgot", email: string, captchaToken: string): Promise<void> {
    await this.api.post(`auth/${kind}`, { email, captchaToken });
  }

  /** Asks to send the setup link to the owner address in the site's settings. */
  async requestSetup(captchaToken: string): Promise<void> {
    await this.api.post("auth/setup/link", { captchaToken });
  }

  /** The second factor, sent with the ticket to the sign-in address of its kind. The sign-in screen drops the used ticket. */
  async secondFactor(path: string, proof: object): Promise<boolean> {
    await this.api.post(path, { ...proof, ticket: this.ticket() });
    return this.confirmed();
  }

  /** Makes the first owner from the setup link and signs in. Returns the recovery codes, shown once. */
  async setup(input: SetupInput): Promise<string[]> {
    const { recoveryCodes } = await this.api.post<{ recoveryCodes: string[] }>("auth/setup", input);
    await this.confirmed();
    return recoveryCodes;
  }

  /** A new password with a recovery code. Returns how many codes are left, or false for the second factor. */
  async recover(
    login: string,
    code: string,
    password: string,
    captchaToken: string,
  ): Promise<number | false> {
    const body = { login, code, password, captchaToken };
    const result = await this.api.post<LoginResult & { codesLeft: number }>("auth/recovery", body);
    return (await this.passed(result)) && result.codesLeft;
  }

  async signOut(): Promise<void> {
    await this.api.post("auth/logout");
    this.expire();
  }

  /** Forget the person and go to sign in (sign out, or the session ended). */
  expire(): void {
    this.user.set(null);
    this.busy.set(false);
    this.ticket.set(null);
    void this.router.navigateByUrl("/login");
  }

  /** A wrong code is refused with a 401 too: only a session that is really gone ends the visit. */
  private async recheck(): Promise<void> {
    this.rechecking = true;
    const gone = await this.check().then(
      (signedIn) => !signedIn,
      () => false,
    );
    this.rechecking = false;
    if (gone && (this.user() || this.busy())) this.expire();
  }

  /** The first factor passed: signed in, or the ticket for the second one is kept. */
  private async passed(result: LoginResult): Promise<boolean> {
    if (result.status === "signed_in") return this.confirmed();
    this.methods.set(result.methods);
    this.ticket.set(result.ticket);
    return false;
  }

  /** After a sign-in step the session must really exist. */
  private async confirmed(): Promise<boolean> {
    if (!(await this.check())) throw new Error("No session");
    return true;
  }
}
