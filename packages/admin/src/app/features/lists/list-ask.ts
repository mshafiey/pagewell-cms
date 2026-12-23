import { Component, inject, input } from "@angular/core";
import type { ListSummary } from "@pagewell/schemas";
import { COPIED, copyText, listRequest, NOT_COPIED } from "../../shared/ai-request";
import { languageLabel, siteLocales } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { Icon } from "../../shared/ui/icon";
import { ToastService } from "../../shared/ui/toast";
import { ENTRY_FIELDS, LIST_LABELS, word } from "./list-words";

const CAN_TOO =
  "Your AI can do this too. It can add, change and remove entries. You check them and press Apply.";

/** "Copy request" (31.20): a ready request that lets the owner's AI fill this list in the test preview. */
@Component({
  selector: "pw-list-ask",
  imports: [Button, Icon],
  template: `
    <div class="mt-4 flex flex-wrap items-center gap-2 rounded-xl bg-primary-soft p-3 text-sm text-primary-soft-fg">
      <pw-icon name="sparkle" class="size-5 shrink-0" />
      <p class="min-w-0 flex-1">{{ canToo }}</p>
      <button pwButton size="sm" variant="secondary" type="button" (click)="copy()">Copy request</button>
    </div>
  `,
})
export class ListAsk {
  readonly list = input.required<ListSummary>();
  private readonly toast = inject(ToastService);
  protected readonly canToo = CAN_TOO;

  protected async copy(): Promise<void> {
    const { type } = this.list();
    const fields = [...ENTRY_FIELDS[type].main, ...ENTRY_FIELDS[type].more].map((f) => f.label);
    const text = listRequest({
      name: word(this.list(), "name"),
      kind: LIST_LABELS[type].name,
      languages: siteLocales().map(languageLabel),
      fields,
    });
    const copied = await copyText(text);
    this.toast.show(copied ? COPIED : NOT_COPIED, copied ? "success" : undefined);
  }
}
