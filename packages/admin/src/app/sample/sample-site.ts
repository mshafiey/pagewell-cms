import { ChangeDetectionStrategy, Component, inject, type OnInit, signal } from "@angular/core";
import type { PresetId, SandboxView } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { changeSample, loadSample, readSample, stopSample } from "./sample.api";

const NAMES: Record<PresetId, string> = { personal: "Personal blog", company: "Company" };

/**
 * The sample site, for the owner: start one on an empty site, load another one, stop it. Shows nothing
 * on a site with real content. Each of the three deletes or replaces something, so each asks first.
 */
@Component({
  selector: "pw-sample-site",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (view(); as sample) {
      @if (sample.active || sample.canStart) {
        <section class="card stack" aria-labelledby="sample-title">
          @if (sample.active) {
            <h2 id="sample-title">The sample site is on</h2>
            <p>Visitors see the sample “{{ names[sample.preset!] }}”. You and your AI cannot add your own content until you stop it.</p>
          } @else {
            <h2 id="sample-title">Try a sample site</h2>
            <p>Your site is empty. Fill it with made-up content to look around. Visitors see it too, and you stop
              it here when you want to start your own site.</p>
          }
          @if (confirm(); as next) {
            @if (sample.active) {
              <p><strong>This removes all content on the site,</strong> also what you or your AI changed in the
                sample: posts, pages, menus, lists, categories, tags, app items, redirects, the sample photos,
                preview links, and the website design with its drafts and older versions.</p>
              <p>The sample’s Business and voice goes too, with any draft that waits there, unless you saved or
                approved your own.</p>
            }
            @if (next === "stop") {
              <p>The look, logo, opening hours and time zone go back to the standard ones.</p>
            } @else {
              <p>The sample’s look, logo, opening hours and time zone replace the ones you have now.
                @if (!sample.active) { A website design you made before is deleted when you stop the sample. }</p>
            }
            <p>You cannot undo this.
              @if (sample.active) { These stay: the people, the site’s name and languages, your apps and their
                settings, your own photos, and messages from visitors. }</p>
            <div class="row">
              <button type="button" [disabled]="busy()" (click)="run(next)">Yes, {{ next === "stop" ? "stop" : "load" }} the sample</button>
              <button type="button" class="secondary" (click)="confirm.set(null)">Cancel</button>
            </div>
          } @else {
            @if (sample.active) {
              <p class="muted">Turned an app on or off? Load the sample again to see the app’s own sample.</p>
            }
            <div class="row">
              @if (sample.active) { <button type="button" (click)="confirm.set('stop')">Stop the sample</button> }
              @for (preset of sample.presets; track preset) {
                <button type="button" class="secondary" (click)="confirm.set(preset)">{{ preset === sample.preset ? "Load it again" : "Load “" + names[preset] + "”" }}</button>
              }
            </div>
          }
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
    readSample(this.api).then(
      (view) => this.view.set(view),
      (err) => this.error.set(errorMessage(err, "Could not check for a sample site.")),
    );
  }

  protected async run(next: PresetId | "stop"): Promise<void> {
    const active = !!this.view()?.active;
    this.busy.set(true);
    this.notice.set("");
    this.error.set("");
    const { view, error } = await changeSample(this.api, () =>
      next === "stop" ? stopSample(this.api) : loadSample(this.api, next, active),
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
  }
}
