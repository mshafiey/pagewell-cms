import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { Button } from "../../shared/ui/button";
import { Card } from "../../shared/ui/card";
import { DialogFrame, UiDialog } from "../../shared/ui/dialog";
import { Icon } from "../../shared/ui/icon";
import { Tile } from "../../shared/ui/tile";
import { HOW_TO, TEMPORARY_TEXT, TEMPORARY_TITLE, type TemporaryPart } from "./temporary.logic";
import { TemporaryStore } from "./temporary.store";

type HowTo = (typeof HOW_TO)[TemporaryPart];

/** The short how-to behind each link: numbered steps in plain words. */
@Component({
  selector: "pw-temporary-how-dialog",
  imports: [DialogFrame, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog [title]="how.link">
      <ol class="grid gap-2 ps-5">
        @for (step of how.steps; track $index) { <li class="list-decimal">{{ step }}</li> }
      </ol>
      <p class="mt-3 rounded-lg bg-muted p-3 text-sm">{{ how.note }}</p>
      <ng-container footer><button pwButton (click)="ref.close()">OK</button></ng-container>
    </pw-dialog>
  `,
})
export class TemporaryHowDialog {
  protected readonly how = inject<HowTo>(DIALOG_DATA);
  protected readonly ref = inject<DialogRef<void>>(DialogRef);
}

/** Home card "Two things are temporary": a reminder only, owners only. */
@Component({
  selector: "pw-temporary-card",
  host: { class: "block empty:hidden" },
  imports: [Button, Card, Icon, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.parts(); as parts) {
      @if (parts.length > 0) {
        <section pwPanel aria-labelledby="temporary-title" data-testid="temporary-card">
          <h2 id="temporary-title" class="font-semibold">{{ title() }}</h2>
          <p class="mt-1 text-sm text-fg-muted">{{ text.intro }}</p>
          <ul class="mt-4 grid gap-4 sm:grid-cols-2">
            @if (parts.includes("address")) {
              <li class="flex gap-3" data-part="address">
                <pw-tile tint="amber" size="sm"><pw-icon name="external" class="size-4" /></pw-tile>
                <div class="min-w-0 text-sm">
                  <b class="block font-semibold">Your address</b>
                  <p class="break-all font-medium" dir="ltr">{{ siteHost }}</p>
                  <p>{{ text.address }}</p>
                  <button type="button" class="pw-press mt-1 min-h-11 rounded-sm text-start font-semibold text-primary underline hover:no-underline" (click)="how('address')">{{ howTo.address.link }}</button>
                </div>
              </li>
            }
            @if (parts.includes("email")) {
              <li class="flex gap-3" data-part="email">
                <pw-tile tint="amber" size="sm"><pw-icon name="cat-chat" class="size-4" /></pw-tile>
                <div class="min-w-0 text-sm">
                  <b class="block font-semibold">Your emails</b>
                  <p>{{ text.email }}</p>
                  <button type="button" class="pw-press mt-1 min-h-11 rounded-sm text-start font-semibold text-primary underline hover:no-underline" (click)="how('email')">{{ howTo.email.link }}</button>
                </div>
              </li>
            }
          </ul>
          <button pwButton variant="secondary" class="mt-3" (click)="store.hide()">Hide for now</button>
        </section>
      }
    }
  `,
})
export class TemporaryCard {
  protected readonly store = inject(TemporaryStore);
  private readonly dialog = inject(UiDialog);
  protected readonly howTo = HOW_TO;
  protected readonly text = TEMPORARY_TEXT;
  protected readonly siteHost = location.hostname;
  protected readonly title = computed(() => TEMPORARY_TITLE[this.store.parts().length === 2 ? 2 : 1]);

  constructor() {
    void this.store.load();
  }

  protected how(part: TemporaryPart): void {
    this.dialog.open<void, HowTo>(TemporaryHowDialog, HOW_TO[part]);
  }
}
