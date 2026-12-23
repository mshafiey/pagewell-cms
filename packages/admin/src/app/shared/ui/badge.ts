import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger" | "info" | "ai";

const TONES: Record<BadgeTone, string> = {
  neutral: "bg-muted text-fg-muted",
  primary: "bg-primary-soft text-primary-soft-fg",
  success: "bg-success-soft text-success-soft-fg",
  warning: "bg-warning-soft text-warning-soft-fg",
  danger: "bg-danger-soft text-danger-soft-fg",
  info: "bg-info-soft text-info-soft-fg",
  ai: "bg-ai-soft text-ai-soft-fg",
};

/** Small status label, emoji welcome: `<pw-badge tone="success">Published</pw-badge>`. */
@Component({
  selector: "pw-badge",
  template: "<ng-content />",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { "[class]": "classes()" },
})
export class Badge {
  readonly tone = input<BadgeTone>("neutral");
  protected readonly classes = computed(
    () =>
      `inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap ${TONES[this.tone()]}`,
  );
}
