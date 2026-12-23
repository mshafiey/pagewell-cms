import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

/** Line icons (24 × 24 grid, stroke 1.7, round caps: style D). Add a path here when a screen needs a new icon. */
const PATHS = {
  home: "M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z",
  file: "M7 3.5h7l4 4V20H7zM14 3.5V8h4M10 12h5M10 16h5",
  pages: "M8 3h8l4 4v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM4 7v13a1 1 0 0 0 1 1h11",
  image:
    "M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8.5 10.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 20",
  tag: "M4 4h7l9 9-7 7-9-9zM8 8h.01",
  menu: "M4 6h16M4 12h16M4 18h16",
  palette:
    "M12 3a9 9 0 0 0 0 18c1 0 1.5-.7 1.5-1.5 0-.4-.2-.8-.4-1.1-.3-.3-.4-.6-.4-1 0-.8.7-1.4 1.5-1.4H16a5 5 0 0 0 5-5c0-4.4-4-8-9-8zM7.5 11h.01M10 7.5h.01M14 7.5h.01M16.5 11h.01",
  redirect: "M4 7h11a5 5 0 0 1 0 10H9M8 3 4 7l4 4",
  external: "M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5",
  users:
    "M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 20v-1a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  clock: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2",
  sparkle:
    "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z",
  gear: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  down: "M6 9l6 6 6-6",
  up: "M12 19V5M6 11l6-6 6 6",
  phone: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM11 18h2",
  computer: "M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM9 21h6M12 17v4",
  eye: "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  back: "M15 5l-7 7 7 7",
  chevrons: "M8 9l4-4 4 4M8 15l4 4 4-4",
  logout: "M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  // Style D menu (phase 13 sketches).
  photo: "M4 5h16v14H4zM4 15l5-4 4 3 3-2 4 3",
  layout: "M5 4h14v5H5zM5 12h14v8H5z",
  lines: "M4 7h16M4 12h16M4 17h10",
  grid: "M5.5 4h4A1.5 1.5 0 0 1 11 5.5v4A1.5 1.5 0 0 1 9.5 11h-4A1.5 1.5 0 0 1 4 9.5v-4A1.5 1.5 0 0 1 5.5 4zM14.5 4h4A1.5 1.5 0 0 1 20 5.5v4a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 13 9.5v-4A1.5 1.5 0 0 1 14.5 4zM5.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4A1.5 1.5 0 0 1 9.5 20h-4A1.5 1.5 0 0 1 4 18.5v-4A1.5 1.5 0 0 1 5.5 13zM14.5 13h4a1.5 1.5 0 0 1 1.5 1.5v4a1.5 1.5 0 0 1-1.5 1.5h-4a1.5 1.5 0 0 1-1.5-1.5v-4a1.5 1.5 0 0 1 1.5-1.5z",
  // First-time setup (13.11).
  pen: "M4 20l4-1 11-11-3-3L5 16zM14 6l3 3",
  building: "M4 21V5h10v16M14 9h6v12M7 9h2M7 13h2M7 17h2",
  mail: "M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM3.5 6.5l8.5 6 8.5-6",
  bag: "M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0",
  check: "M5 12l5 5 9-10",
  forward: "M5 12h14M13 6l6 6-6 6",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3",
  key: "M14 10a4 4 0 1 0-3.9 4L11 15h2v2h2v2h3v-3l-5-5.9",
  bold: "M7 4h6a3.5 3.5 0 0 1 0 7H7zM7 11h7a3.5 3.5 0 0 1 0 7H7z",
  italic: "M14 4h-4M14 20h-4M15 4l-6 16",
  h2: "M4 5v14M4 12h8M12 5v14M16 10a2.5 2.5 0 1 1 4 2l-4 5h4.5",
  h3: "M4 5v14M4 12h8M12 5v14M16 9h4l-2.5 3a2.5 2.5 0 1 1-1.5 4.5",
  list: "M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01",
  olist: "M10 6h10M10 12h10M10 18h10M4 5l1.5-1v5M4 14h3l-3 4h3",
  quote: "M5 17c0-4 1-7 4-9M13 17c0-4 1-7 4-9M5 17h4v-4M13 17h4v-4",
  undo: "M9 7L4 12l5 5M4 12h10a5 5 0 0 1 0 10",
  redo: "M15 7l5 5-5 5M20 12H10a5 5 0 0 0 0 10",
  // Category icons (13.4, sketch names).
  "cat-news":
    "M5 4h11a1 1 0 0 1 1 1v14a1 1 0 0 0 2 0V8h1M5 4a1 1 0 0 0-1 1v13a2 2 0 0 0 2 2h13M8 8h6M8 12h6M8 16h4",
  "cat-city": "M4 20h16M6 20V9l5-3v14M11 20V4l7 3v13M14 10h1M14 13h1M14 16h1M8 12h1M8 15h1",
  "cat-cloud": "M7 18a4 4 0 0 1-.5-7.97A6 6 0 0 1 18 9a4.5 4.5 0 0 1-.5 9z",
  "cat-leaf": "M5 19c0-8 5-13 14-14 0 9-5 14-12 14M5 19l7-7",
  "cat-bike":
    "M2 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M15 17.5a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M5.5 17.5L9 10h6l3.5 7.5M12 17.5L9 10M14 6h2l-1 4",
  "cat-food": "M4 10h16l-1.5 9a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1zM8 10l3-6M16 10l-3-6M9 14v3M15 14v3",
  "cat-sport":
    "M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0M12 7l4 3-1.5 4.5h-5L8 10zM12 3v4M16 10l4-1M14.5 14.5l2 4M9.5 14.5l-2 4M8 10L4 9",
  "cat-music": "M9 18V5l11-2v13M3 18a3 3 0 1 0 6 0a3 3 0 1 0-6 0M14 16a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
  "cat-work":
    "M4 8h16a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V6a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M3 13h18",
  "cat-school": "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6",
  "cat-health": "M12 20s-7-4.5-9-9a4.5 4.5 0 0 1 9-3a4.5 4.5 0 0 1 9 3c-2 4.5-9 9-9 9z",
  "cat-vote": "M5 12h14v8H5zM8 12V5h8v7M10 8l1.5 1.5L14 7",
  "cat-shop": "M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2",
  "cat-form": "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3",
  "cat-chat": "M4 5h16v11H9l-5 4zM8 10h8",
} as const;

export type IconName = keyof typeof PATHS;

/** An icon name that came from the server (a plugin's own words): the fallback when we do not draw it. */
export function iconOr(name: string, fallback: IconName): IconName {
  return Object.hasOwn(PATHS, name) ? (name as IconName) : fallback;
}

/** `<pw-icon name="home" />` — decorative (hidden from screen readers); size it with `class="size-5"`. */
@Component({
  selector: "pw-icon",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "inline-block shrink-0", "aria-hidden": "true" },
  template: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="stroke()"
    stroke-linecap="round" stroke-linejoin="round" class="size-full"><path [attr.d]="d()" /></svg>`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly stroke = input(1.7);
  protected readonly d = computed(() => PATHS[this.name()]);
}
