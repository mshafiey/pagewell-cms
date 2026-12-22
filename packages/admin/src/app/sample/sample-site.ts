import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from "@angular/core";
import type { PresetId, SandboxView } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { loadSample, readSample, stopSample } from "./sample.api";

const NAMES: Record<PresetId, string> = { personal: "Personal blog", company: "Company" };

/**
 * The sample site, for the owner: start one on an empty site, load another one, stop it. Shows nothing
 * on a site with real content. Loading another and stopping both delete all content, so each asks again.
 */
@Component({
  selector: "pw-sample-site",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as sample) {
      @if (sample.active) {
        <section class="card stack" aria-labelledby="sample-title">
          <h2 id="sample-title">The sample site is on</h2>
          <p>Visitors see the sample “{{ names[sample.preset!] }}”. You and your AI cannot add your own content until you stop it.</p>
          @if (confirm(); as next) {
            <p><strong>This removes all content on the site,</strong> also what you or your AI changed in the
              sample: posts, pages, menus, lists, categories, tags, app items, redirects, the sample photos,
              preview links, and the website design with its drafts and older versions. The look, logo, opening
              hours and time zone go back to the standard ones. The sample’s Business and voice goes too, unless
              you made it your own. You cannot undo this.</p>
            <p>These stay: the people, the site’s name and languages, your apps and their settings, your own
              photos, and messages from visitors.</p>
            <div class="row">
              @if (next === "stop") {
                <button type="button" [disabled]="busy()" (click)="stop()">Yes, remove it all</button>
              } @else {
                <button type="button" [disabled]="busy()" (click)="load(next)">Yes, remove it all and load “{{ names[next] }}”</button>
              }
              <button type="button" class="secondary" (click)="confirm.set(null)">Cancel</button>
            </div>
          } @else {
            <p class="muted">Turned an app on or off? Load the sample again to see the app’s own sample.</p>
            <div class="row">
              <button type="button" (click)="confirm.set('stop')">Stop the sample</button>
              @for (preset of sample.presets; track preset) {
                <button type="button" class="secondary" (click)="confirm.set(preset)">{{ preset === sample.preset ? "Load it again" : "Load “" + names[preset] + "”" }}</button>
              }
            </div>
          }
        </section>
      } @else if (sample.canStart) {
        <section class="card stack" aria-labelledby="sample-title">
          <h2 id="sample-title">Try a sample site</h2>
          <p>Your site is empty. Fill it with made-up content to look around. Visitors see it too, and you stop
            it here when you want to start your own site.</p>
          <p class="muted">A sample replaces the look, logo, opening hours and time zone, if you set them.</p>
          <div class="row">
            @for (preset of sample.presets; track preset) {
              <button type="button" class="secondary" [disabled]="busy()" (click)="load(preset)">Start “{{ names[preset] }}”</button>
            }
          </div>
        </section>
      }
    }
    @if (notice()) { <p role="status" class="ok">{{ notice() }}</p> }
    @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
  `,
})
export class SampleSite implements OnInit {
  private readonly api = inject(Api);
  protected readonly names = NAMES;
  protected readonly view = signal<SandboxView | null>(null);
  /** What waits for a yes: the sample to load, or the stop. */
  protected readonly confirm = signal<PresetId | "stop" | null>(null);
  protected readonly busy = signal(false);
  protected readonly notice = signal("");
  protected readonly error = signal("");

  ngOnInit(): void {
    void this.run(() => readSample(this.api), "", "Could not check for a sample site.");
  }

  protected load(preset: PresetId): Promise<void> {
    const active = !!this.view()?.active;
    return this.run(
      () => loadSample(this.api, preset, active),
      "The sample is loaded.",
      "Could not load the sample.",
    );
  }

  protected stop(): Promise<void> {
    return this.run(
      () => stopSample(this.api),
      "The sample is gone and the site is empty.",
      "Could not stop the sample.",
    );
  }

  private async run(action: () => Promise<SandboxView>, done: string, failure: string): Promise<void> {
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    try {
      this.view.set(await action());
      this.notice.set(done);
    } catch (err) {
      this.error.set(errorMessage(err, failure));
    } finally {
      this.confirm.set(null);
      this.busy.set(false);
    }
  }
}
