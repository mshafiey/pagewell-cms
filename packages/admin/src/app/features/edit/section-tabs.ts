import { Component, computed, inject, input, linkedSignal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { type ListType, listNameIn } from "@pagewell/schemas";
import { mainLocale } from "../../shared/site-languages";
import { Button } from "../../shared/ui/button";
import { Control, FormField } from "../../shared/ui/form-field";
import { Icon } from "../../shared/ui/icon";

import { type TabItem, Tabs } from "../../shared/ui/tabs";
import { ListsStore } from "../lists/lists.store";
import { BLOCK_FORMS } from "../pages/block-forms";
import { EditStore } from "./edit.store";
import { PartEditStore } from "./part-edit.store";
import { SectionActions } from "./section-actions";
import type { SectionSource } from "./section-source";

/** A whole section: which list, place, another kind, copy, hide, remove (31.12; no look of its own, 32.13). */
@Component({
  selector: "pw-section-tabs",
  imports: [Button, Control, FormField, Icon, RouterLink, Tabs],
  template: `
    @let s = section();
    <pw-tabs [tabs]="tabs()" [(selected)]="tab">
      @switch (tab()) {
        @case ("list") {
          <pw-form-field label="Which list to show here">
            <select pwSelect [value]="s.listId ?? ''" (change)="save(s.setList($any($event.target).value))">
              @for (l of listsHere(); track l.id) { <option [value]="l.id" [selected]="l.id === s.listId">{{ l.name }}</option> }
            </select>
          </pw-form-field>
          <div class="mt-3 flex flex-wrap gap-2">
            @if (s.listId) { <a pwButton variant="secondary" size="sm" routerLink="/lists" [queryParams]="{ list: s.listId }">Edit this list</a> }
            <button pwButton variant="secondary" size="sm" type="button" (click)="newList(s)"><pw-icon name="plus" class="size-4" />New list</button>
          </div>
        }
        @case ("move") {
          <div class="flex flex-wrap gap-2">
            <button pwButton variant="secondary" size="sm" type="button" [disabled]="s.first" (click)="save(s.move(-1))"><pw-icon name="up" class="size-4" />Move up</button>
            <button pwButton variant="secondary" size="sm" type="button" [disabled]="s.last" (click)="save(s.move(1))"><pw-icon name="down" class="size-4" />Move down</button>
          </div>
        }
        @case ("replace") {
          <button pwButton variant="secondary" size="sm" type="button" (click)="actions.replace(s)">Choose another section</button>
          <p class="mt-2 text-xs text-fg-muted">The new section takes this place. You can undo it.</p>
        }
        @case ("more") {
          <div class="flex flex-wrap gap-2">
            <button pwButton variant="secondary" size="sm" type="button" (click)="actions.copy(s)">Copy</button>
            <button pwButton variant="secondary" size="sm" type="button" (click)="save(s.setHidden(!s.hidden))">
              <pw-icon name="eye" class="size-4" />{{ s.hidden ? "Show to visitors" : "Hide from visitors" }}
            </button>
            <button pwButton variant="danger" size="sm" type="button" (click)="remove(s)">Remove</button>
          </div>
          <p class="mt-2 text-xs text-fg-muted">{{ s.hidden ? "Visitors do not see this section." : "You can undo it." }}</p>
        }
      }
    </pw-tabs>
    @if (edit.problem(); as p) { <p role="alert" class="mt-3 text-sm text-danger">{{ p }}</p> }
  `,
})
export class SectionTabs {
  readonly section = input.required<SectionSource>();

  protected readonly edit = inject(PartEditStore);
  protected readonly actions = inject(SectionActions);
  private readonly lists = inject(ListsStore);
  private readonly pageEdit = inject(EditStore);

  protected readonly tabs = computed<TabItem[]>(() => {
    const tab = (id: string, label: string, on = true) => (on ? [{ id, label }] : []);
    return [
      ...tab("list", "List", !!this.listType()),
      ...tab("move", "Move"),
      ...tab("replace", "Replace"),
      ...tab("more", "More"),
    ];
  });
  protected readonly tab = linkedSignal<TabItem[], string>({
    source: this.tabs,
    computation: (all, before) =>
      before && all.some((t) => t.id === before.value) ? before.value : (all[0]?.id ?? "move"),
  });
  private readonly listType = computed(() => {
    const field = BLOCK_FORMS[this.section().type as keyof typeof BLOCK_FORMS]?.fields.find(
      (f) => f.kind === "list",
    );
    return field?.kind === "list" ? (field.listType as ListType) : undefined;
  });
  protected readonly listsHere = computed(() =>
    (this.lists.lists() ?? [])
      .filter((l) => l.type === this.listType())
      .map((l) => ({
        id: l.id,
        name: listNameIn(l.texts, this.pageEdit.locale(), mainLocale()),
      })),
  );

  constructor() {
    if (!this.lists.lists()) void this.lists.load().catch(() => undefined);
  }

  protected save(changes: Parameters<PartEditStore["save"]>[0]): void {
    void this.edit.save(changes);
  }

  protected async newList(s: SectionSource): Promise<void> {
    const type = this.listType();
    if (type) await this.actions.newList(s, type);
  }

  protected async remove(s: SectionSource): Promise<void> {
    if (await this.edit.save(s.remove())) this.actions.choose(null);
  }
}
