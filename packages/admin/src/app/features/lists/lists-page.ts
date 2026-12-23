import { Component, computed, inject, signal } from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import type { ListSummary, ListType, SiteChange } from "@pagewell/schemas";
import { apiErrorMessage } from "../../core/api-client";
import { THROWN } from "../../shared/apply-dialog";
import { Running } from "../../shared/running";
import { SiteDraftStore } from "../../shared/site-draft.store";
import { Badge } from "../../shared/ui/badge";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { ConfirmService } from "../../shared/ui/confirm-dialog";
import { UiDialog } from "../../shared/ui/dialog";
import { EmptyState } from "../../shared/ui/empty-state";
import { Explainer } from "../../shared/ui/explainer";
import { PageHeader } from "../../shared/ui/page-header";
import { ToastService } from "../../shared/ui/toast";
import { SettingsStore } from "../settings/settings.store";
import { ListAsk } from "./list-ask";
import { ListEntries } from "./list-entries";
import { ListEntry, type ListEntryData } from "./list-entry";
import { ListName, type ListNameData } from "./list-name";
import { type Entry, LIST_KINDS, LIST_LABELS, LIST_TEXT, type TextsInput, word } from "./list-words";
import { ListsStore } from "./lists.store";

const SAVED = "Saved in the test preview. Press Apply when you are ready.";
const FAILED = "That did not work. Try again.";

/** Lists (31.6): prices, opening hours, people … in one place. Everything here is a change in the test preview. */
@Component({
  selector: "pw-lists-page",
  host: { class: "pw-kit block" },
  imports: [Badge, Button, EmptyState, Explainer, ListAsk, ListEntries, PageHeader, Card, RouterLink],
  templateUrl: "./lists-page.html",
})
export class ListsPage {
  protected readonly store = inject(ListsStore);
  protected readonly preview = inject(SiteDraftStore);
  private readonly settings = inject(SettingsStore);
  private readonly dialog = inject(UiDialog);
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  protected readonly running = new Running();
  protected readonly failure = signal<string | null>(null);
  protected readonly kinds = LIST_KINDS;
  protected readonly kindLabels = LIST_LABELS;
  protected readonly text = LIST_TEXT;
  protected readonly kind = signal<ListType>("prices");
  private readonly chosen = signal<string | null>(null);
  /** The owner chose a kind. */
  private picked = false;
  protected readonly labels = computed(() => LIST_LABELS[this.kind()]);
  protected readonly ofKind = computed(() =>
    (this.store.lists() ?? []).filter((l) => l.type === this.kind()),
  );
  /** The list on screen: the chosen one, else the first of its kind. */
  protected readonly head = computed(
    () => this.ofKind().find((l) => l.id === this.chosen()) ?? this.ofKind()[0] ?? null,
  );
  protected readonly open = computed(() => {
    const open = this.store.current();
    return open && open.id === this.head()?.id ? open.data : null;
  });
  protected readonly canUndo = computed(() => this.preview.last() !== null && !this.running.is());

  constructor() {
    void this.init();
  }

  private async init(): Promise<void> {
    if (!this.settings.settings()) await this.settings.load();
    await this.work("load", async () => {
      await this.store.load();
      // The editor opens one list by its id (`/lists?list=…`); a new one asks for its name first (`&name=1`, 31.24).
      const query = this.route.snapshot.queryParamMap;
      const asked = this.store.lists()?.find((l) => l.id === query.get("list"));
      if (asked && !this.picked) this.chosen.set(asked.id);
      if (asked && query.has("name")) this.rename(asked);
      const first = asked ?? this.store.lists()?.[0];
      // A kind tapped while the screen loaded stays.
      if (first && !this.picked) this.kind.set(first.type);
    });
  }

  protected count(kind: ListType): number {
    return (this.store.lists() ?? []).filter((l) => l.type === kind).length;
  }

  protected nameOf(list: ListSummary): string {
    return word(list, "name");
  }

  /** A page the editor can show it on: drafts are not in the editor. */
  protected shownOn(list: ListSummary): ListSummary["usedOn"][number] | undefined {
    return list.usedOn.find((u) => !u.draft);
  }

  protected places(list: ListSummary): string {
    const nameOf = (u: ListSummary["usedOn"][number]) => {
      const name = u.title ?? LIST_TEXT.frontPage;
      return u.draft ? LIST_TEXT.draft(name) : name;
    };
    return list.usedOn.map(nameOf).join(", ");
  }

  protected show(kind: ListType, id: string | null = null): void {
    this.picked = true;
    this.kind.set(kind);
    this.chosen.set(id);
    void this.work("open", async () => {});
  }

  private last: Promise<unknown> = Promise.resolve();

  /**
   * Does the work, then shows the list on screen as it is now. The answer is what went wrong, or null.
   * One after the other: a tap while the screen loads waits its turn (`Running` is not made for two at once).
   */
  private work(key: string, run: () => Promise<void>, silent = false): Promise<string | null> {
    const mine = this.last.then(() => this.workNow(key, run, silent));
    this.last = mine;
    return mine;
  }

  private async workNow(key: string, run: () => Promise<void>, silent: boolean): Promise<string | null> {
    this.failure.set(null);
    let problem: string | null = null;
    await this.running.run(key, async () => {
      try {
        await run();
      } catch (err) {
        problem = apiErrorMessage(err, FAILED);
        // Somebody (or the AI) changed it meanwhile: show the newest state behind the message.
        await this.store.load().catch(() => {});
      }
      await this.store.open(this.head()?.id ?? null).catch((err) => {
        problem ??= apiErrorMessage(err, FAILED);
      });
    });
    if (!silent) this.failure.set(problem);
    return problem;
  }

  private async change(key: string, changes: SiteChange[], silent = false): Promise<string | null> {
    const problem = await this.work(key, () => this.store.change(changes), silent);
    if (!problem) this.toast.show(SAVED, "success");
    return problem;
  }

  protected newList(): void {
    const before = new Set(this.store.lists()?.map((l) => l.id));
    this.openName([], this.labels().newList, async (texts) => {
      const type = this.kind();
      const run = async () => {
        await this.store.change([{ op: "add_list", type, texts }]);
        this.chosen.set(this.store.lists()?.find((l) => !before.has(l.id))?.id ?? null);
      };
      const problem = await this.work("new", run, true);
      if (!problem) this.toast.show(SAVED, "success");
      return problem;
    });
  }

  protected rename(list: ListSummary): void {
    this.openName(list.texts, "Name and text", (texts) =>
      this.change("rename", [{ op: "set_list", list: list.id, texts }], true),
    );
  }

  private openName(
    texts: readonly object[],
    title: string,
    save: (texts: TextsInput) => Promise<string | null>,
  ): void {
    const data: ListNameData = { title, texts, save, example: this.labels().example };
    this.dialog.open<void, ListNameData>(ListName, data);
  }

  protected async copyList(list: ListSummary): Promise<void> {
    const before = new Set(this.store.lists()?.map((l) => l.id));
    const problem = await this.work("copy", async () => {
      await this.store.change([{ op: "copy_list", list: list.id }]);
      this.chosen.set(this.store.lists()?.find((l) => !before.has(l.id))?.id ?? null);
    });
    if (!problem) this.toast.show("Copy made. Give it its own name.", "success");
  }

  protected turn(list: ListSummary): void {
    void this.change("turn", [{ op: "hide_list", list: list.id, hidden: !list.off }]);
  }

  protected async removeList(list: ListSummary): Promise<void> {
    const places = this.places(list);
    const name = this.nameOf(list);
    const ok = await this.confirm.ask({
      title: "Delete this list",
      message: places ? LIST_TEXT.deleteShownList(name, places) : LIST_TEXT.deleteList(name),
      confirmLabel: "Delete list",
      danger: true,
    });
    if (ok) await this.change("remove", [{ op: "remove_list", list: list.id }]);
  }

  protected editEntry(list: ListSummary, entry: Entry | null): void {
    const data: ListEntryData = {
      type: list.type,
      entry,
      save: (values) => {
        const change: SiteChange = entry
          ? { op: "set_list_entry", list: list.id, entry: entry.id, ...values }
          : { op: "add_list_entry", list: list.id, ...values, texts: values.texts ?? {} };
        return this.change("entry", [change], true);
      },
    };
    this.dialog.open<void, ListEntryData>(ListEntry, data);
  }

  /** Hiding and moving show by themselves: no message. */
  protected hideEntry(list: ListSummary, entry: Entry): void {
    const hidden = !entry.hidden;
    void this.work("entry", () =>
      this.store.change([{ op: "hide_list_entry", list: list.id, entry: entry.id, hidden }]),
    );
  }

  protected copyEntry(list: ListSummary, entry: Entry): void {
    void this.change("entry", [{ op: "copy_list_entry", list: list.id, entry: entry.id }]);
  }

  protected moveEntry(list: ListSummary, { entry, after }: { entry: Entry; after: string | null }): void {
    void this.work("entry", () =>
      this.store.change([{ op: "move_list_entry", list: list.id, entry: entry.id, after }]),
    );
  }

  /** No question first: "Undo" is right there. */
  protected removeEntry(list: ListSummary, entry: Entry): void {
    void this.change("entry", [{ op: "remove_list_entry", list: list.id, entry: entry.id }]);
  }

  protected async undo(): Promise<void> {
    const step = this.preview.last();
    if (step) await this.work("undo", () => this.store.undo(step.id));
  }

  protected async apply(): Promise<void> {
    const choice = await this.preview.askToApply();
    if (choice === "throw") {
      const problem = await this.work("apply", () => this.preview.throwAway());
      if (!problem) this.toast.show(THROWN);
    } else if (choice) {
      const problem = await this.work("apply", () => this.store.apply(choice.apply));
      if (!problem) this.toast.show("Your changes are on the website now.", "success");
    }
  }
}
