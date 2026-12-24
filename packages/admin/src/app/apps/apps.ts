import { ChangeDetectionStrategy, Component, computed, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { PluginInfo } from "@pagewell/schemas";
import { firstValueFrom } from "rxjs";
import { Api, errorMessage } from "../core/api";
import { Card } from "../shared/ui/card";
import { UiDialog } from "../shared/ui/dialog";
import { Icon, iconOr } from "../shared/ui/icon";
import { PageHeader } from "../shared/ui/page-header";
import { Switch } from "../shared/ui/switch";
import { Tile } from "../shared/ui/tile";
import { AppTurnOffDialog, type TurnOffData } from "./app-turn-off-dialog";
import { turnApp } from "./apps.api";
import { InstalledApps } from "./installed-apps";

/** Apps: one card per app of this site, with a switch and plain words (owners and admins). */
@Component({
  selector: "pw-apps",
  imports: [Icon, RouterLink, Card, PageHeader, Switch, Tile],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "pw-kit block" },
  template: `
    <pw-page-header title="Apps" [description]="summary()" />
    @if (failure(); as err) { <p role="alert" class="mb-3 text-danger">{{ err }}</p> }
    @if (loaded()) {
      <ul class="grid max-w-4xl gap-4 lg:grid-cols-2">
        @for (app of apps.list(); track app.id) {
          <li pwPanel [attr.data-app]="app.id">
            <div class="flex items-center gap-3">
              <pw-tile [tint]="isOn(app) ? 'teal' : 'grey'"><pw-icon [name]="icon(app)" class="size-5" /></pw-tile>
              <span class="min-w-0 grow">
                <b class="block font-semibold">{{ app.about.name }}</b>
                <span class="text-sm" [class]="isOn(app) ? 'text-success' : 'text-fg-muted'">{{ isOn(app) ? "On" : "Off" }}</span>
              </span>
              <pw-switch [checked]="isOn(app)" [disabled]="busy()" (checkedChange)="toggle(app, $event)">
                <span class="sr-only">{{ app.about.name }}</span>
              </pw-switch>
            </div>
            <p class="mt-3 text-sm"><span class="sr-only">What is this? </span>{{ app.about.what }}</p>
            <p class="mt-1 text-sm text-fg-muted"><b class="font-semibold">Adds:</b> {{ app.about.adds }}</p>
            @if (isOn(app)) {
              <p class="mt-3 flex flex-wrap gap-4 text-sm empty:hidden">
                @if (screenOf(app); as screen) { <a [routerLink]="screen" class="text-primary underline">Open {{ app.about.name }}</a> }
                @if (app.settings.length) { <a [routerLink]="['/apps', app.id, 'settings']" class="text-primary underline">Settings</a> }
              </p>
            }
          </li>
        } @empty {
          <li pwPanel class="text-fg-muted">There are no apps for your site yet.</li>
        }
      </ul>
      <p class="mt-4 max-w-4xl text-sm text-fg-muted">
        Off means hidden, not deleted. Need an app that is not here? Ask the person who set up your site.
      </p>
    }
  `,
})
export class Apps {
  private readonly api = inject(Api);
  private readonly dialog = inject(UiDialog);
  protected readonly apps = inject(InstalledApps);
  protected readonly loaded = signal(false);
  protected readonly failure = signal("");
  protected readonly busy = signal(false);
  /** While the "Turn off?" question is open the switch already shows off; "Keep it on" puts it back. */
  private readonly asking = signal<string | null>(null);
  protected readonly summary = computed(() => {
    const apps = this.apps.list();
    if (!this.loaded() || apps.length === 0) return "Extra parts for your site.";
    const on = apps.filter((app) => this.isOn(app)).length;
    return `Extra parts for your site. ${on} of ${apps.length} ${on === 1 ? "is" : "are"} on.`;
  });

  constructor() {
    this.apps.load().then(
      () => this.loaded.set(true),
      (err: unknown) => this.failure.set(errorMessage(err, "Could not load your apps.")),
    );
  }

  protected isOn(app: PluginInfo): boolean {
    return app.status !== "off" && this.asking() !== app.id;
  }

  protected icon(app: PluginInfo) {
    return iconOr(app.about.icon, "grid");
  }

  /** The screen the app names, else its first list or inbox. */
  protected screenOf({ id, about, screens, inboxes }: PluginInfo): string | null {
    if (about.screen) return about.screen;
    if (screens[0]) return `/apps/${id}/${screens[0].name}`;
    return inboxes[0] ? `/apps/${id}/inbox/${inboxes[0].name}` : null;
  }

  protected async toggle(app: PluginInfo, on: boolean): Promise<void> {
    if (this.busy()) return;
    this.failure.set("");
    this.busy.set(true);
    try {
      if (!on) {
        this.asking.set(app.id);
        if (!(await this.confirmOff(app))) return;
      }
      await turnApp(this.api, app.id, on);
      await this.apps.load();
    } catch (err) {
      this.failure.set(errorMessage(err, "Could not save."));
      await this.apps.load().catch(() => {}); // the switch shows what is true now, if it can be read
    } finally {
      this.asking.set(null);
      this.busy.set(false);
    }
  }

  private async confirmOff(app: PluginInfo): Promise<boolean> {
    const data: TurnOffData = { name: app.about.name, adds: app.about.adds };
    const ref = this.dialog.open<boolean, TurnOffData>(AppTurnOffDialog, data);
    return (await firstValueFrom(ref.closed)) === true;
  }
}
