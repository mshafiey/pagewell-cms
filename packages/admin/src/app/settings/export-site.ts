import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { Api } from "../core/api";
import { Attempt } from "../core/attempt";
import { Button } from "../shared/ui/button";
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

/** "Export all": one file with everything on the site, to keep. */
@Component({
  selector: "pw-export-site",
  imports: [Button],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <h2 id="st-export" class="mb-3 flex items-center gap-2 font-semibold">Export</h2>
    <p class="mb-3 text-sm text-fg-muted">All content, settings and the media file list as one JSON file. No passwords or sessions.
      Keep it private: it has drafts, and names and email addresses of people.</p>
    <button pwButton type="button" variant="secondary" [busy]="attempt.busy()" (click)="save()">Export all</button>
    @if (attempt.error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ attempt.error() }}</p> }
  `,
})
export class ExportSite {
  private readonly api = inject(Api);
  protected readonly attempt = new Attempt();

  protected async save(): Promise<void> {
    await this.attempt.run(async () => {
      const copy = await exportSite(this.api);
      download(`pagewell-export-${copy.exportedAt.slice(0, 10)}.json`, JSON.stringify(copy));
    }, "Could not export the site.");
  }
}
