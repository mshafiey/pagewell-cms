import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  type OnDestroy,
  type OnInit,
  signal,
} from "@angular/core";
import { RouterLink } from "@angular/router";
import { shortDate } from "../../shared/short-date";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { Explainer } from "../../shared/ui/explainer";
import { Icon } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { ConnectAiStore } from "./connect-ai.store";
import { AI_APPS, type AiApp, ASKS, CHECKED_ON, FIRST_ASK } from "./connect-ai-content";

const FIT_TONE = { easy: "success", setup: "warning", limited: "neutral" } as const;

@Component({
  selector: "pw-connect-ai-page",
  host: { class: "pw-kit block" },
  imports: [RouterLink, Badge, Button, Card, Explainer, Icon, PageHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./connect-ai-page.html",
})
export class ConnectAiPage implements OnInit, OnDestroy {
  protected readonly store = inject(ConnectAiStore);
  protected readonly apps = AI_APPS;
  protected readonly asks = ASKS;
  protected readonly firstAsk = FIRST_ASK;
  protected readonly checkedOn = CHECKED_ON;
  protected readonly fitTone = FIT_TONE;
  protected readonly date = shortDate;
  protected readonly picked = signal<AiApp["id"]>("claude");
  protected readonly app = computed(() => AI_APPS.find((a) => a.id === this.picked()) ?? AI_APPS[0]);
  /** Connected, but the person asked to see the steps for another AI app. */
  protected readonly addAnother = signal(false);
  /** The app the connected client looks like ("Claude", "ChatGPT"…), for the "Open" button. */
  protected readonly connectedApp = computed(() => {
    const name = this.store.connected()?.clientName.toLowerCase() ?? "";
    return AI_APPS.find((a) => name.includes(a.id)) ?? null;
  });
  /** What was copied last: "link", "name" or a sentence. */
  protected readonly copied = signal<string | null>(null);
  /** What the browser refused to copy (clipboard blocked or not allowed). */
  protected readonly copyFailed = signal<string | null>(null);

  /** Wait first, then load: leaving the page during the load still stops the wait (`ngOnDestroy`). */
  ngOnInit(): void {
    this.store.waitForFirst();
    void this.store.loadGrants();
  }

  ngOnDestroy(): void {
    this.store.stopWaiting();
  }

  protected async copy(what: string, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(what);
      this.copyFailed.set(null);
    } catch {
      this.copied.set(null);
      this.copyFailed.set(what);
    }
  }
}
