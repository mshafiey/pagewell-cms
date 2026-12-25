import { computed, Injectable, inject, signal } from "@angular/core";
import { type OAuthGrantSummary, siteShortName } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiError } from "../../core/api";
import { ApiClient } from "../../core/api-client";
import { siteOrigin } from "../../shared/live-site";

export type ConnectionCheck = "idle" | "checking" | "ok" | "failed";

/** Look for a new sign-in every 5 s for at most 10 min, then stop (the page offers "Check again"). */
const POLL_MS = 5000;
const POLL_MAX = 120;

/** MCP URL, the person's connected AI apps (with a short wait for the first one) and the "test connection"
 *  check. The check is a plain same-origin GET of the public metadata document the AI app reads first. */
@Injectable({ providedIn: "root" })
export class ConnectAiStore {
  private readonly api = inject(ApiClient);
  private timer: ReturnType<typeof setInterval> | undefined;
  readonly mcpUrl = `${globalThis.location.origin}/mcp`;
  /** In the order Claude asks for them: it makes a name from the link, and the person changes it after that. */
  readonly toPaste = [
    { what: "link", text: this.mcpUrl },
    { what: "name", text: siteShortName(new URL(siteOrigin()).host) },
  ];
  readonly check = signal<ConnectionCheck>("idle");
  /** `null` until loaded. */
  readonly grants = signal<OAuthGrantSummary[] | null>(null);
  readonly waiting = signal(false);
  /** The newest connected AI app, or `null`. */
  readonly connected = computed(() => {
    const list = this.grants() ?? [];
    return list.reduce<OAuthGrantSummary | null>((a, g) => (a && a.createdAt > g.createdAt ? a : g), null);
  });

  async loadGrants(): Promise<void> {
    try {
      this.grants.set(await firstValueFrom(this.api.get<OAuthGrantSummary[]>("oauth/grants")));
    } catch (err) {
      // Signed out, not allowed or rate limited: stop asking. Other errors: a later poll may work.
      if (err instanceof ApiError && [401, 403, 429].includes(err.status)) this.stopWaiting();
    }
    if (this.connected()) this.stopWaiting();
  }

  /** Polls until an AI app is connected; call `stopWaiting` when the page closes. */
  waitForFirst(): void {
    if (this.connected() || this.timer) return;
    let tries = 0;
    this.waiting.set(true);
    this.timer = setInterval(() => {
      if (++tries > POLL_MAX) this.stopWaiting();
      else if (!document.hidden) void this.loadGrants();
    }, POLL_MS);
  }

  stopWaiting(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.waiting.set(false);
  }

  async test(): Promise<void> {
    this.check.set("checking");
    try {
      const answer = await fetch("/.well-known/oauth-protected-resource");
      const doc = (await answer.json()) as { resource?: string };
      this.check.set(doc.resource === this.mcpUrl ? "ok" : "failed");
    } catch {
      this.check.set("failed");
    }
  }
}
