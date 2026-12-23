import { computed, Injectable, inject, signal } from "@angular/core";
import type { ApprovalItem, ReviewChange, ReviewChanges } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { ApiClient } from "../../core/api-client";
import { BusinessStore } from "../business/business.store";
import { draftChanges } from "../business/business-changes";
import { ApprovalsStore, isLiveChange } from "./approvals.store";

export interface ReviewLanguage {
  locale: string;
  changes: ReviewChange[];
}
export const itemKey = (item: ApprovalItem): string => `${item.type}:${item.id ?? ""}`;

/**
 * 19.5: one waiting item at a time. The queue is the inbox as it was when the review started; approve, send
 * back and skip all move to the next one. The actions are the existing ones (publish, back to draft with a
 * reason, approve the profile draft): nothing new can be done here.
 */
@Injectable({ providedIn: "root" })
export class ReviewStore {
  private readonly api = inject(ApiClient);
  private readonly inbox = inject(ApprovalsStore);
  private readonly business = inject(BusinessStore);

  readonly queue = signal<ApprovalItem[]>([]);
  readonly index = signal(0);
  readonly current = computed(() => this.queue()[this.index()] ?? null);
  /** 27.1 (#399): the inbox has items this screen leaves out (menu, tag, category proposals, or a next page). */
  readonly leftOut = signal(false);
  /** `null` while the changes of the current item load. */
  readonly languages = signal<ReviewLanguage[] | null>(null);
  readonly isNew = signal(false);
  /** Changed things that are not shown as text (cover photo, category, tags). */
  readonly other = signal<string[]>([]);
  /** 20.5: when the item on screen was changed after it was sent; `null` = as it was sent. */
  readonly changedAt = signal<string | null>(null);
  /** 24.16: a proposed change whose live post was changed since: it can only be sent back. */
  readonly old = signal(false);
  /** The version on screen: Approve and Send back are refused when it changed since. */
  readonly version = signal<string | undefined>(undefined);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly approved = signal(0);
  /** 24.11: a page was published, but making it the home page did not work. */
  readonly homeFailed = signal(false);
  /** The buttons work only once the changes of the item on screen are shown and nothing is being sent. */
  readonly ready = computed(() => !this.busy() && this.languages() !== null);
  /** Whether the changes on screen really loaded. */
  private readonly shown = signal(false);
  /** Approve and Send back need more than Skip: nobody answers what they could not see. */
  readonly canAnswer = computed(() => this.ready() && this.shown());

  /** Loads the inbox and starts at `key` (an inbox row) or at the first item. */
  async start(key: string | null): Promise<void> {
    await this.inbox.load();
    // 24.13: proposals are approved on their own cards in the list; 24.16: a change to a live post is checked here.
    const list = this.inbox.list();
    const all = list?.items ?? [];
    const items = all.filter((i) => i.type !== "proposal" || isLiveChange(i));
    this.queue.set(items);
    this.leftOut.set(items.length < all.length || list?.more === true);
    this.approved.set(0);
    this.index.set(
      Math.max(
        0,
        items.findIndex((i) => itemKey(i) === key),
      ),
    );
    await this.loadChanges();
  }

  /** `makeHome` (24.11): the tick on a page whose sender asked for it; the page is published first. */
  approve(makeHome = false): Promise<void> {
    this.homeFailed.set(false);
    return this.act(async (item) => {
      if (item.type === "profile") await this.approveProfile();
      else if (item.type === "proposal") await this.proposal(item, "approve", { updatedAt: this.version() });
      else await this.transition(item, { to: "published" });
      this.approved.update((n) => n + 1);
      if (makeHome && item.type === "page") await this.makeHome(item);
    });
  }

  /** The store of Business and voice keeps its problem to itself; here a refused draft must not count as approved. */
  private async approveProfile(): Promise<void> {
    await this.business.approve();
    if (this.business.error()) throw new Error("The draft was not approved");
  }

  /** Published already: a failed home change must not look like a failed approval. */
  private async makeHome(item: ApprovalItem): Promise<void> {
    try {
      await firstValueFrom(this.api.post(`pages/${item.id}/home`, {}));
    } catch {
      this.homeFailed.set(true);
    }
  }

  /** 24.11: every waiting item goes back with a note for the AI. Never publishes. */
  sendBack(note: string): Promise<void> {
    return this.act((item) => {
      if (item.type === "profile") return this.business.sendBack(note);
      if (item.type === "proposal") return this.proposal(item, "send-back", { note });
      return this.transition(item, { to: "draft", note });
    });
  }

  async skip(): Promise<void> {
    if (this.ready()) await this.next();
  }

  private async next(): Promise<void> {
    this.index.update((i) => i + 1);
    await this.loadChanges();
  }

  private proposal(item: ApprovalItem, action: "approve" | "send-back", body: object): Promise<unknown> {
    return firstValueFrom(this.api.post(`proposals/${item.id}/${action}`, body));
  }

  private transition(item: ApprovalItem, body: object): Promise<unknown> {
    const seen = { baseRevision: this.version() };
    return firstValueFrom(this.api.post(`${item.type}s/${item.id}/transition`, { ...body, ...seen }));
  }

  private async act(run: (item: ApprovalItem) => Promise<unknown>): Promise<void> {
    const item = this.current();
    if (!item || !this.canAnswer()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await run(item);
    } catch {
      // 20.5: most often it changed while it was on screen: show the new version, then say so.
      await this.loadChanges();
      if (this.shown())
        this.error.set("That did not work: it was changed meanwhile. Look at it again, or skip it.");
      return;
    } finally {
      this.busy.set(false);
    }
    await this.next();
  }

  private async loadChanges(): Promise<void> {
    const item = this.current();
    this.languages.set(null);
    this.shown.set(false);
    this.isNew.set(false);
    this.other.set([]);
    this.changedAt.set(null);
    this.old.set(false);
    this.version.set(undefined);
    this.error.set(null);
    if (!item) return;
    // An answer for an item that is no longer on screen is dropped, so a diff never shows under another title.
    const stale = () => this.current() !== item;
    try {
      if (item.type === "profile") {
        await this.business.load();
        if (stale()) return;
        // That store keeps its problem to itself, and maybe an older draft.
        if (this.business.error()) throw new Error("The draft did not load");
        const view = this.business.view();
        const locales = view?.draft?.texts.map((t) => t.locale) ?? [];
        this.isNew.set(false);
        this.languages.set(
          view?.draft
            ? locales.map((locale) => ({
                locale,
                changes: draftChanges(view.live, view.draft ?? view.live, locale),
              }))
            : [],
        );
        this.shown.set(true);
        return;
      }
      const path =
        item.type === "proposal"
          ? `proposals/${item.id}/changes`
          : `approvals/${item.type}/${item.id}/changes`;
      const changes = await firstValueFrom(this.api.get<ReviewChanges>(path));
      if (stale()) return;
      this.isNew.set(changes.isNew);
      this.other.set(changes.other);
      this.changedAt.set(changes.changedAt ?? null);
      this.old.set(changes.old === true);
      this.version.set(changes.updatedAt);
      this.languages.set(changes.languages);
      this.shown.set(true);
    } catch {
      if (stale()) return;
      this.languages.set([]);
      this.error.set("Could not load what changed. Open it in the editor to check it.");
    }
  }
}
