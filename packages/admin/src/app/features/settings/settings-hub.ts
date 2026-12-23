import { ChangeDetectionStrategy, Component, computed, inject } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Auth } from "../../core/auth";
import { settingsGroups } from "../../settings/settings-links";
import { Card } from "../../shared/ui/card";
import { Icon } from "../../shared/ui/icon";
import { PageHeader } from "../../shared/ui/page-header";
import { Tile } from "../../shared/ui/tile";

/** The Settings hub: one row per settings area (sketch Settings.dc.html). */
@Component({
  selector: "pw-settings-hub",
  host: { class: "pw-kit block" },
  imports: [Icon, RouterLink, Card, PageHeader, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <pw-page-header title="Settings" description="Everything about your site in one place." />
    <div class="grid max-w-2xl gap-4">
      @for (g of groups(); track g.label) {
        <section pwPanel class="p-0" [attr.aria-label]="g.label">
          <ul class="divide-y divide-border">
            @for (r of g.rows; track r.path) {
              <li>
                <a [routerLink]="r.path" class="pw-press flex min-h-14 items-center gap-3 p-3 hover:bg-hover">
                  <pw-tile tint="blue" size="sm"><pw-icon [name]="r.icon" /></pw-tile>
                  <span class="min-w-0 grow"><b class="block text-sm font-semibold">{{ r.title }}</b><small class="text-fg-muted">{{ r.hint }}</small></span>
                  <span aria-hidden="true" class="text-fg-muted">›</span>
                </a>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p>Your role has no settings. Ask an owner or admin.</p>
      }
    </div>
  `,
})
export class SettingsHub {
  private readonly auth = inject(Auth);
  protected readonly groups = computed(() => settingsGroups(this.auth.user()?.role));
}
