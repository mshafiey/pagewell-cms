import { Injectable, inject, signal } from "@angular/core";
import type { SiteSetupInput } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient, apiErrorMessage } from "../../core/api-client";

/** Sends the setup answers (one request). */
@Injectable({ providedIn: "root" })
export class WelcomeStore {
  private readonly api = inject(ApiClient);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  async finish(input: SiteSetupInput): Promise<boolean> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.post<null>("site-setup", input));
      return true;
    } catch (e) {
      this.error.set(apiErrorMessage(e, "Could not set up the site. Please try again."));
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}
