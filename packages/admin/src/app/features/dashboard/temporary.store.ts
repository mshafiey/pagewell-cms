import { computed, Injectable, inject, signal } from "@angular/core";
import type { TemporaryThings } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { Auth } from "../../core/auth";
import { temporaryParts } from "./temporary.logic";

function readHidden(key: string): number | null {
  try {
    const at = Number(globalThis.localStorage?.getItem(key));
    return Number.isFinite(at) && at > 0 ? at : null;
  } catch {
    return null;
  }
}

/** The two temporary things: the facts come from the server, "Hide for now" is kept per person in this browser. */
@Injectable({ providedIn: "root" })
export class TemporaryStore {
  private readonly api = inject(ApiClient);
  private readonly auth = inject(Auth);
  private readonly facts = signal<TemporaryThings | null>(null);
  private readonly hiddenAt = signal<number | null>(null);
  private readonly key = computed(() => `pw.temporary.hidden.${this.auth.user()?.userId ?? "anon"}`);
  readonly parts = computed(() => temporaryParts(this.facts(), this.hiddenAt(), Date.now()));

  /** A failed read shows no card: it is only a reminder. */
  async load(): Promise<void> {
    this.hiddenAt.set(readHidden(this.key()));
    this.facts.set(
      await firstValueFrom(this.api.get<TemporaryThings>("settings/temporary")).catch(() => null),
    );
  }

  hide(): void {
    const now = Date.now();
    this.hiddenAt.set(now);
    try {
      globalThis.localStorage?.setItem(this.key(), String(now));
    } catch {
      // Private mode: hidden until the next visit.
    }
  }
}
