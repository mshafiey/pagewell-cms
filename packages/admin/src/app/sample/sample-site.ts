import { ChangeDetectionStrategy, Component, inject, type OnInit, output, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { PresetId, SandboxView } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Button } from "../shared/ui/button";
import { Card } from "../shared/ui/card";
import { changeSample, loadSample, readSample, stopSample } from "./sample.api";

const NAMES: Record<PresetId, string> = { personal: "Personal blog", company: "Company" };

/**
 * How the owner starts: the first setup on an empty site; while the sample site is on, load another one or
 * stop it. Shows nothing on a site with real content. Both sample actions delete content, so each asks first.
 */
@Component({
  selector: "pw-sample-site",
  imports: [Button, Card, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as sample) {
      @if (sample.canStart) {
        <section pwPanel class="grid gap-3" aria-labelledby="setup-title">
          <h2 id="setup-title" class="text-lg font-semibold">Set up your website</h2>
          <p class="text-fg-muted">Your website is empty. Three short questions start it.</p>
          <div><a pwButton routerLink="/welcome">Set up my website</a></div>
        </section>
      } @else if (sample.active) {
        <section pwPanel class="grid gap-3" aria-labelledby="sample-title">
          <h2 id="sample-title" class="text-lg font-semibold">The sample site is on</h2>
          <p>Visitors see the sample “{{ names[sample.preset!] }}”. You and your AI cannot add your own content until you stop it.</p>
          @if (confirm(); as next) {
            <p><strong>This removes all content on the site,</strong> also what you or your AI changed in the
              sample: posts, pages, menus, lists, categories, tags, app items, redirects, the sample photos,
              preview links, and the website design with its drafts and older versions.</p>
            <p>The sample’s Business and voice goes too, with any draft that waits there, unless you saved or
              approved your own.</p>
            @if (next === "stop") {
              <p>The look, logo, opening hours and time zone go back to the standard ones.</p>
            } @else {
              <p>The sample’s look, logo, opening hours and time zone replace the ones you have now.</p>
            }
            <p>You cannot undo this. These stay: the people, the site’s name and languages, your apps and their
              settings, your own photos, and messages from visitors.</p>
            <div class="flex flex-wrap gap-2">
              <button pwButton type="button" [disabled]="busy()" (click)="run(next)">Yes, {{ next === "stop" ? "stop" : "load" }} the sample</button>
              <button pwButton variant="secondary" type="button" (click)="confirm.set(null)">Cancel</button>
            </div>
          } @else {
            <p class="text-fg-muted">Turned an app on or off? Load the sample again to see the app’s own sample.</p>
            <div class="flex flex-wrap gap-2">
              <button pwButton type="button" (click)="confirm.set('stop')">Stop the sample</button>
              @for (preset of sample.presets; track preset) {
                <button pwButton variant="secondary" type="button" (click)="confirm.set(preset)">{{ preset === sample.preset ? "Load it again" : "Load “" + names[preset] + "”" }}</button>
              }
            </div>
          }
        </section>
      }
    }
    @if (notice()) { <p role="status" class="mt-2 text-sm text-success">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="mt-2 text-sm text-danger">{{ error() }}</p> }
  `,
})
export class SampleSite implements OnInit {
  private readonly api = inject(Api);
  /** The content of the site is another one now. */
  readonly changed = output<void>();
  protected readonly names = NAMES;
  protected readonly view = signal<SandboxView | null>(null);
  /** What waits for a yes: the sample to load, or the stop. */
  protected readonly confirm = signal<PresetId | "stop" | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  ngOnInit(): void {
    this.load();
  }

  private load(): void {
    readSample(this.api).then(
      (view) => this.view.set(view),
      (err) => this.error.set(errorMessage(err, "Could not check for a sample site.")),
    );
  }

  protected async run(next: PresetId | "stop"): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    const { view, error } = await changeSample(this.api, () =>
      next === "stop" ? stopSample(this.api) : loadSample(this.api, next),
    );
    this.view.set(view);
    if (error)
      this.error.set(errorMessage(error, "Something went wrong. Reload the page to see the site now."));
    else
      this.notice.set(
        next === "stop" ? "The sample is gone and the site is empty." : "The sample is loaded.",
      );
    this.confirm.set(null);
    this.busy.set(false);
    this.changed.emit();
  }
}
