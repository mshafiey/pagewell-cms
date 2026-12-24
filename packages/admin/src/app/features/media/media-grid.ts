import { ChangeDetectionStrategy, Component, computed, input, output } from "@angular/core";
import type { Media, MediaUse, MediaUses } from "@pagewell/schemas";
import { inSiteLanguage } from "../../shared/site-languages";
import { mediaUrl } from "./media.store";

/** Grid or list of media. Emits the chosen item; the parent decides what that means. */
@Component({
  selector: "pw-media-grid",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul [class]="layout()">
      @for (m of items(); track m.id) {
        <li>
          <button class="pw-press" type="button" (click)="chosen.emit(m)"
            [class]="'flex w-full gap-3 rounded-2xl bg-surface p-2 text-start shadow-sm ring-1 ring-fg/10 hover:ring-primary focus-visible:outline-2 focus-visible:outline-ring ' + (view() === 'grid' ? 'flex-col' : 'items-center')">
            @if (m.mimeType === 'application/pdf') {
              <span [class]="'grid shrink-0 place-items-center rounded-xl bg-tint-pink text-tint-pink-fg ' + (view() === 'grid' ? 'aspect-[4/3] w-full text-3xl' : 'size-16 text-xl')" aria-hidden="true">PDF</span>
            } @else {
              <img [src]="thumb(m)" [alt]="altOf(m)" loading="lazy" [attr.width]="m.width" [attr.height]="m.height"
                [class]="view() === 'grid' ? 'aspect-[4/3] w-full rounded-xl object-cover' : 'size-16 rounded-xl object-cover'" />
            }
            <span class="min-w-0 text-sm">
              <span class="block truncate font-medium" dir="auto">{{ m.filename }}</span>
              @if (m.width) { <span class="text-xs text-fg-muted">{{ m.width }}×{{ m.height }}</span> } @else if (m.mimeType === 'application/pdf') { <span class="text-xs text-fg-muted">PDF</span> }
              @if (uses(); as all) {
                @if (all[m.id]; as used) { <span class="line-clamp-2 text-xs text-fg-muted">Used on <bdi>{{ namesOf(used) }}</bdi></span> }
                @else { <span class="block text-xs text-fg-muted">Not used yet</span> }
              }
            </span>
          </button>
        </li>
      }
    </ul>
  `,
})
export class MediaGrid {
  readonly items = input.required<Media[]>();
  readonly view = input<"grid" | "list">("grid");
  /** Says under each photo where it is used. */
  readonly uses = input<MediaUses | null>(null);
  readonly chosen = output<Media>();

  /** In a dialog (with `uses`) there is room for three. */
  protected readonly layout = computed(() => {
    if (this.view() === "list") return "space-y-2";
    const wide = this.uses() ? "" : "lg:grid-cols-4 xl:grid-cols-6";
    return `grid grid-cols-2 gap-3 sm:grid-cols-3 ${wide}`;
  });

  protected readonly namesOf = (used: MediaUse[]) => used.map((use) => use.name).join(", ");

  protected thumb(m: Media): string {
    return mediaUrl(m, m.variants.includes(480) ? 480 : undefined);
  }

  protected altOf(m: Media): string {
    return inSiteLanguage(m.alt)?.alt ?? "";
  }
}

export function matchesSearch(m: Media, q: string): boolean {
  const needle = q.trim().toLowerCase();
  return (
    !needle ||
    m.filename.toLowerCase().includes(needle) ||
    m.alt.some((a) => a.alt.toLowerCase().includes(needle))
  );
}

export function matchesKind(m: Media, kind: string): boolean {
  return kind === "all" || (kind === "pdf") === (m.mimeType === "application/pdf");
}
