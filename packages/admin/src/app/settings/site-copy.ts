import { ChangeDetectionStrategy, Component, inject, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { exportSite } from "./settings.api";

/** Saves the browser a file with these words. */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

/** One file with everything on the site, to keep. */
@Component({
  selector: "pw-site-copy",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p><a routerLink="/settings">← Settings</a></p>
    <h1>Download a copy</h1>
    <p>One file with your pages, posts, menus, settings, the items of your apps and the messages from visitors. For
      photos it has their list and texts, not the pictures. No passwords are in it.</p>
    <p><strong>Keep it private:</strong> it has drafts, and names and email addresses of people.</p>
    <button type="button" [disabled]="attempt.busy()" (click)="save()">{{ attempt.busy() ? "Collecting…" : "Download the copy" }}</button>
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
  `,
})
export class SiteCopy {
  private readonly api = inject(Api);
  protected readonly attempt = new Attempt();
  protected readonly notice = signal("");

  protected async save(): Promise<void> {
    this.notice.set("");
    await this.attempt.run(async () => {
      const copy = await exportSite(this.api);
      download(`pagewell-export-${copy.exportedAt.slice(0, 10)}.json`, JSON.stringify(copy));
      this.notice.set("The copy is in your downloads.");
    }, "Could not collect the copy. Try again.");
  }
}
