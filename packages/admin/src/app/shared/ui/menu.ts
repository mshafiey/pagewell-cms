import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from "@angular/cdk/menu";
import { Directive } from "@angular/core";

/**
 * Dropdown menu on CDK menu (arrow keys, typeahead, Escape, focus return):
 * `<button pwButton [pwMenuTrigger]="m">…</button>
 *  <ng-template #m><div pwMenu><button pwMenuItem>Edit</button></div></ng-template>`
 */
@Directive({
  selector: "[pwMenuTrigger]",
  hostDirectives: [{ directive: CdkMenuTrigger, inputs: ["cdkMenuTriggerFor: pwMenuTrigger"] }],
})
export class MenuTrigger {}

@Directive({
  selector: "[pwMenu]",
  hostDirectives: [CdkMenu],
  host: { class: "flex min-w-44 flex-col rounded-md border border-border bg-surface p-1 shadow-md" },
})
export class Menu {}

@Directive({
  selector: "[pwMenuItem]",
  hostDirectives: [
    {
      directive: CdkMenuItem,
      inputs: ["cdkMenuItemDisabled: disabled"],
      outputs: ["cdkMenuItemTriggered: triggered"],
    },
  ],
  host: {
    class:
      "pw-press flex w-full items-center gap-2 rounded-sm px-3 py-2 text-start text-sm outline-none hover:bg-muted focus:bg-muted aria-disabled:pointer-events-none aria-disabled:opacity-50",
  },
})
export class MenuItem {}
