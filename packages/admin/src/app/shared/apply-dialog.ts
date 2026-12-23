import { DIALOG_DATA, DialogRef } from "@angular/cdk/dialog";
import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { type SiteDraftPart, type SiteDraftStep, THROWN_AWAY_LABEL } from "@pagewell/schemas";
import { inSiteLanguage, LANGUAGES } from "./site-languages";
import { Button } from "./ui/button";
import { DialogFrame } from "./ui/dialog";

/** What the person chose in "Apply these changes?". */
export type ApplyChoice = "apply" | "throw" | undefined;

/** Said after "Throw away changes"; the throw-away is a step of its own. */
export const THROWN = "Your changes are thrown away. Undo brings them back.";

const EVERY_PAGE = "On every page";
const PAGES = "On some pages";
const LISTS = "Lists, where they are shown";
const BY_AI = " (by your AI)";

type State = SiteDraftPart["state"];
/** 31.25: what a part is now, not the steps that led there. A removed page is always named. */
/** A part this screen has no words for (never a raw key). */
const PART_CHANGED = "Part of the website changed";
const LINES: Record<string, Record<State, string>> = {
  page: { new: "New page", changed: "Page changed", removed: "Page removed" },
  list: { new: "New list", changed: "List changed", removed: "List removed" },
  menu: { new: "Menu changed", changed: "Menu changed", removed: "Menu removed" },
  theme: { new: "New theme", changed: "Theme changed", removed: "Theme removed" },
};
const WHOLE: Record<string, string> = {
  look: "Look changed",
  texts: "Site name and texts changed",
};
const MENU_NAMES: Record<string, string> = { main: "Main menu", footer: "Footer menu" };

const REACH = [
  ["page:", PAGES],
  ["list:", LISTS],
] as const;

/** What the dialog is given: the steps, newest first, and the parts that wait now. */
export interface ApplyData {
  steps: SiteDraftStep[];
  parts: SiteDraftPart[];
}

/** The newest waiting step the owner's AI made, or undefined. */
export const newestAiStep = (data: ApplyData): SiteDraftStep | undefined =>
  waitingSteps(data).find((s) => s.viaAi);

/** Only what waits now: not before (or at) the last throw-away, not undone, and touching a part that waits. */
function waitingSteps({ steps, parts }: ApplyData): SiteDraftStep[] {
  const thrown = steps.findIndex((s) => !s.undone && s.label === THROWN_AWAY_LABEL);
  const keys = new Set(parts.map((p) => p.key));
  return (thrown < 0 ? steps : steps.slice(0, thrown)).filter(
    (s) => !s.undone && s.keys.some((k) => keys.has(k)),
  );
}

/** One line for a part as it is now: "New page: Cakes", "Page removed: Services", "Menu changed: Main menu (English)". */
export function partLine(part: SiteDraftPart): string {
  const [kind = "", menu = "", locale] = part.key.split(":");
  const whole = WHOLE[kind];
  if (whole) return whole;
  const label = LINES[kind]?.[part.state] ?? PART_CHANGED;
  const language = LANGUAGES.find((l) => l.id === locale)?.name;
  const name =
    kind === "menu"
      ? `${MENU_NAMES[menu] ?? menu} (${language ?? locale})`
      : inSiteLanguage(part.names)?.name;
  return name ? `${label}: ${name}` : label;
}

/** The parts waiting in the test preview, one line each as they are now, newest first, grouped by where
 *  visitors see them (31.16, 31.25). `onlyAi`: only the parts the owner's AI changed (the AI bar, 31.20). */
export function changeGroups(data: ApplyData, onlyAi = false): { reach: string; changes: string[] }[] {
  const steps = waitingSteps(data);
  const newest = (key: string) => steps.find((s) => s.keys.includes(key));
  const order = (key: string) => {
    const at = steps.findIndex((s) => s.keys.includes(key));
    return at < 0 ? steps.length : at;
  };
  const parts = data.parts
    .filter((p) => !onlyAi || steps.some((s) => s.viaAi && s.keys.includes(p.key)))
    .sort((a, b) => order(a.key) - order(b.key));
  const groups = new Map<string, string[]>([EVERY_PAGE, PAGES, LISTS].map((r) => [r, []]));
  for (const part of parts) {
    const reach = REACH.find(([start]) => part.key.startsWith(start))?.[1] ?? EVERY_PAGE;
    const line = partLine(part);
    groups.get(reach)?.push(newest(part.key)?.viaAi ? `${line}${BY_AI}` : line);
  }
  return [...groups].filter(([, c]) => c.length > 0).map(([reach, changes]) => ({ reach, changes }));
}

/** "Apply these changes to your website?" with the list of changes (prototype `pub`). */
@Component({
  selector: "pw-apply-dialog",
  imports: [DialogFrame, Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-dialog title="Apply these changes to your website?">
      <p class="text-fg-muted">Visitors see them right away.</p>
      @for (g of groups; track g.reach) {
        <h3 class="mt-4 text-sm font-semibold">{{ g.reach }}</h3>
        <ul class="mt-1 list-disc ps-5 text-sm">
          @for (c of g.changes; track $index) { <li><bdi>{{ c }}</bdi></li> }
        </ul>
      }
      <ng-container footer>
        <button pwButton variant="danger" (click)="ref.close('throw')">Throw away changes</button>
        <button pwButton variant="secondary" (click)="ref.close(undefined)">Keep testing</button>
        <button pwButton (click)="ref.close('apply')">Apply now</button>
      </ng-container>
    </pw-dialog>
  `,
})
export class ApplyDialog {
  protected readonly groups = changeGroups(inject<ApplyData>(DIALOG_DATA));
  protected readonly ref = inject<DialogRef<ApplyChoice>>(DialogRef);
}
