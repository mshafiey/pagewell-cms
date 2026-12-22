import { Injectable, inject, signal } from "@angular/core";
import type { PluginInfo } from "@pagewell/schemas";
import { Api } from "../core/api";
import { listApps } from "./apps.api";

/** The apps of this site, shared by the menu and the Apps screen, so a change shows in both at once. */
@Injectable({ providedIn: "root" })
export class InstalledApps {
  private readonly api = inject(Api);
  readonly list = signal<PluginInfo[]>([]);

  async load(): Promise<void> {
    this.list.set(await listApps(this.api));
  }
}
