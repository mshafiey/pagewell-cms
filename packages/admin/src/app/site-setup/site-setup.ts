import { ChangeDetectionStrategy, Component, inject, type OnInit, output, signal } from "@angular/core";
import type { Locale, SiteType } from "@pagewell/schemas";
import { Api, problemOf } from "../core/api";
import { Attempt } from "../core/attempt";
import { TextField } from "../forms/text-field";
import { LanguagesField } from "./languages-field";
import { readSetupStart, setUpSite } from "./site-setup.api";

const TYPES: readonly { type: SiteType; name: string; hint: string }[] = [
  { type: "company", name: "Company", hint: "Services, About and Contact pages." },
  { type: "blog", name: "Personal site or blog", hint: "An About page, and your posts." },
];

/** The first setup of an empty site, for the owner: name, languages, kind of site, and what to start with. */
@Component({
  selector: "pw-site-setup",
  imports: [TextField, LanguagesField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="card stack" aria-labelledby="site-setup-title">
      <h2 id="site-setup-title">Set up your website</h2>
      <p>Your website is empty. Answer these questions once to start it.</p>
      @if (locales().length) {
      <form class="stack" (submit)="$event.preventDefault(); submit()">
        <pw-text-field label="Name of your website" [value]="name()" [max]="100" [problem]="nameProblem()"
          (changed)="name.set($event); nameProblem.set('')" />
        <pw-languages-field [chosen]="locales()" (changed)="locales.set($event)" />
        <fieldset>
          <legend>Kind of website</legend>
          @for (t of types; track t.type) {
            <label class="choice">
              <input type="radio" name="type" [checked]="type() === t.type" (change)="type.set(t.type)" />
              <span>{{ t.name }}<br /><span class="muted">{{ t.hint }}</span></span>
            </label>
          }
        </fieldset>
        <fieldset>
          <legend>Start with</legend>
          <label class="choice">
            <input type="radio" name="samples" [checked]="!samples()" (change)="samples.set(false)" />
            <span>My own content<br /><span class="muted">You get the pages above, still empty, and a menu. Visitors read that
              the website is being built until you choose its look under Edit my website.</span></span>
          </label>
          <label class="choice">
            <input type="radio" name="samples" [checked]="samples()" (change)="samples.set(true)" />
            <span>A sample website to look around<br /><span class="muted">Made-up pages, posts and photos, with their own look,
              logo, opening hours and time zone. Visitors see them too. You stop the sample here when you want to
              start your own website; that also deletes a design you made before.</span></span>
          </label>
        </fieldset>
        <button type="submit" [disabled]="attempt.busy()">{{ attempt.busy() ? "Setting up…" : "Set up my website" }}</button>
      </form>
      }
      @if (attempt.error()) { <p role="alert" class="error">{{ attempt.error() }}</p> }
    </section>
  `,
})
export class SiteSetup implements OnInit {
  /** The site is set up; the value tells whether it now shows the sample. */
  readonly done = output<boolean>();
  private readonly api = inject(Api);
  protected readonly types = TYPES;
  protected readonly name = signal("");
  protected readonly locales = signal<Locale[]>([]);
  protected readonly type = signal<SiteType>("company");
  protected readonly samples = signal(false);
  protected readonly nameProblem = signal("");
  protected readonly attempt = new Attempt();

  async ngOnInit(): Promise<void> {
    await this.attempt.run(async () => {
      const start = await readSetupStart(this.api);
      this.name.set(start.name);
      this.locales.set(start.locales);
    }, "Could not load the setup. Reload the page.");
  }

  protected async submit(): Promise<void> {
    if (!this.name().trim()) {
      this.nameProblem.set("Give your website a name.");
      return;
    }
    const samples = this.samples();
    const input = { name: this.name(), locales: this.locales(), type: this.type(), samples };
    const isSetUp = await this.attempt.run(
      () => setUpSite(this.api, input),
      "Could not set up the website. Try again.",
      (err) => this.nameProblem.set(problemOf(err, "name")),
    );
    if (isSetUp) this.done.emit(samples);
  }
}
