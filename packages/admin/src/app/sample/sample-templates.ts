import { ChangeDetectionStrategy, Component, inject, input, output } from "@angular/core";
import type { PresetId } from "@pagewell/schemas";
import { FOCUS_RING } from "../shared/ui/focus";
import { Icon } from "../shared/ui/icon";
import { Tile } from "../shared/ui/tile";
import { SampleStore } from "./sample.store";
import { TEMPLATES } from "./templates";

/** The sample sites as buttons. */
@Component({
  selector: "pw-sample-templates",
  imports: [Icon, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="grid grid-cols-2 gap-3 lg:grid-cols-4" [attr.aria-label]="label()">
      @for (t of templates; track t.id) {
        <li>
          <button class="pw-press" type="button" [class]="buttonClass" [disabled]="!store.view()?.presets?.includes(t.id) || store.busy()"
            (click)="pick.emit(t.id)">
            <pw-tile [tint]="t.tint"><pw-icon [name]="t.icon" /></pw-tile>
            <span class="min-w-0 text-start font-semibold">{{ t.label }}</span>
          </button>
        </li>
      }
    </ul>
  `,
})
export class SampleTemplates {
  protected readonly store = inject(SampleStore);
  protected readonly templates = TEMPLATES;
  protected readonly buttonClass =
    `flex min-h-14 w-full items-center gap-3 rounded-lg border border-border bg-surface p-3 hover:bg-hover disabled:opacity-50 disabled:hover:bg-surface ${FOCUS_RING}`;
  readonly label = input("Templates");
  readonly pick = output<PresetId>();
}
