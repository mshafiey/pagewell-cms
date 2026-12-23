import { Injectable, inject } from "@angular/core";
import type { ContentStatus, Locale } from "@pagewell/schemas";
import { entryTitle } from "./content";
import { Running } from "./running";
import { ConfirmService } from "./ui/confirm-dialog";
import { ToastService } from "./ui/toast";

/** What the posts and pages stores share for the trash. */
export interface TrashStore {
  transition(id: string, input: { to: "draft" }): Promise<unknown>;
  trash(id: string): Promise<unknown>;
  restore(id: string): Promise<unknown>;
  deleteForever(id: string): Promise<unknown>;
  /** Deletes one batch of the trash; `more` = call again. */
  emptyTrash(): Promise<{ deleted: number; more: boolean }>;
}

export interface TrashEntry {
  id: string;
  status: ContentStatus;
  isHome?: boolean;
  translations: readonly { locale: Locale; title: string }[];
}

/** What the trash promises (22.6, ADR 0113). The server holds the real number: `TRASH_KEEP_DAYS`. */
export const TRASH_NOTE = "The trash keeps things for 30 days, then deletes them for good.";

/** The confirm text: only what is true (the trash keeps things for 30 days). */
export function trashMessage(kind: "post" | "page", entry: TrashEntry): string {
  const name = `"${entryTitle(entry)}"`;
  const back = "You can bring it back from the Trash tab for 30 days.";
  if (entry.status === "published")
    return `${name} is live. It comes off your site and moves to the trash. ${back}`;
  if (entry.status === "scheduled")
    return `${name} is scheduled. It will not go live and moves to the trash. ${back}`;
  return `Move the ${kind} ${name} to the trash? ${back}`;
}

/** "Move to trash" and "Restore" for posts and pages (22.1), with the confirm and the result message. */
@Injectable({ providedIn: "root" })
export class TrashService {
  private readonly confirm = inject(ConfirmService);
  private readonly toast = inject(ToastService);
  /** The call that runs now, as "trash:<id>", "restore:<id>", "delete:<id>" or "empty": that button shows busy (22.8). */
  readonly running = new Running();

  /** True when the entry is now in the trash. */
  async trash(store: TrashStore, kind: "post" | "page", entry: TrashEntry): Promise<boolean> {
    if (entry.isHome) {
      this.toast.show("This is your home page. Make another page the home page first.", "danger");
      return false;
    }
    const ok = await this.confirm.ask({
      title: "Move to trash",
      message: trashMessage(kind, entry),
      confirmLabel: "Move to trash",
      danger: true,
    });
    if (!ok) return false;
    return this.running.run(`trash:${entry.id}`, () => this.moveToTrash(store, kind, entry));
  }

  private async moveToTrash(store: TrashStore, kind: "post" | "page", entry: TrashEntry): Promise<boolean> {
    const live = entry.status === "published" || entry.status === "scheduled";
    let offSite = false;
    try {
      // The API only trashes what is not live, so a live or scheduled one goes back to draft first.
      if (live) {
        await store.transition(entry.id, { to: "draft" });
        offSite = true;
      }
      await store.trash(entry.id);
      this.toast.show("Moved to trash. Find it in the Trash tab.", "success");
      return true;
    } catch {
      const half = offSite ? " It is off your site now and is a draft." : "";
      this.toast.show(`Could not move this ${kind} to the trash.${half}`, "danger");
      return false;
    }
  }

  /** True when the entry is out of the trash. */
  async restore(store: TrashStore, kind: "post" | "page", id: string): Promise<boolean> {
    try {
      await this.running.run(`restore:${id}`, () => store.restore(id));
      this.toast.show(`Restored. The ${kind} is back in your list.`, "success");
      return true;
    } catch {
      this.toast.show(`Could not restore this ${kind}.`, "danger");
      return false;
    }
  }

  /** True when the trashed entry is gone for good. */
  async deleteForever(store: TrashStore, kind: "post" | "page", entry: TrashEntry): Promise<boolean> {
    const ok = await this.confirm.ask({
      title: "Delete forever",
      message: `Delete the ${kind} "${entryTitle(entry)}" forever? Its history goes too. This cannot be undone.`,
      confirmLabel: "Delete forever",
      danger: true,
    });
    if (!ok) return false;
    try {
      await this.running.run(`delete:${entry.id}`, () => store.deleteForever(entry.id));
      this.toast.show(`Deleted. The ${kind} is gone for good.`, "success");
      return true;
    } catch {
      this.toast.show(`Could not delete this ${kind}.`, "danger");
      return false;
    }
  }

  /** True when something was deleted (the list should load again), also when it stopped half way. */
  async emptyTrash(store: TrashStore, kind: "post" | "page"): Promise<boolean> {
    const ok = await this.confirm.ask({
      title: "Empty trash",
      message: `Delete every ${kind} in the trash forever? This cannot be undone.`,
      confirmLabel: "Empty trash",
      danger: true,
    });
    if (!ok) return false;
    let deleted = 0;
    try {
      await this.running.run("empty", async () => {
        for (let more = true; more; ) {
          const batch = await store.emptyTrash();
          deleted += batch.deleted;
          more = batch.more && batch.deleted > 0;
        }
      });
      this.toast.show("The trash is empty.", "success");
    } catch {
      this.toast.show(
        `Could not empty the trash.${deleted > 0 ? " Some are deleted, try again." : ""}`,
        "danger",
      );
    }
    return deleted > 0;
  }
}
