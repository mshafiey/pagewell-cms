import { Directive } from "@angular/core";

/**
 * Floating panel (style D: white, 22px corners, 1px ring shadow) for any block of content:
 * `<section pwPanel>…</section>`. Fills the width; pads less on a phone.
 */
@Directive({
  selector: "[pwPanel]",
  host: { class: "block rounded-xl bg-surface p-4 text-fg shadow-sm sm:p-5" },
})
export class Card {}
