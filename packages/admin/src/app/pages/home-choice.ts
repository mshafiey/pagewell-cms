import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  type OnInit,
  output,
  signal,
} from "@angular/core";
import type { Page } from "@pagewell/schemas";
import { Api, errorMessage } from "../core/api";
import { Auth } from "../core/auth";
import { mayPublish } from "../core/roles";
import { HomeNote } from "./home-note";
import { type HomePage, makeHomePage, readHomePage } from "./pages.api";

/** Whether a live page is the home page, and for publishers the button that makes it so. */
@Component({
  selector: "pw-home-choice",
  imports: [HomeNote],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    section {
      margin-block-start: 1.5rem;
    }
    h2 {
      font-size: 1.1rem;
      margin-block: 0;
    }
  `,
  template: `
    @if (isHome() || mayChoose) {
      <section class="card stack" aria-labelledby="home-choice">
        <h2 id="home-choice">Home page</h2>
        @if (isHome()) {
          <p role="status">This is the home page: visitors see it first.</p>
        } @else {
          <pw-home-note [home]="home()" />
          @if (waiting()) {
            <p>Changes of this page are not live yet. {{ canApply() ? "Make them live, or throw them away in “Edit my website”, first." : "An owner or admin can make them live, or you throw them away in “Edit my website”, first." }}</p>
          }
          <button type="button" class="secondary" [disabled]="busy() || waiting()" (click)="choose()">Make this the home page</button>
        }
        @if (error()) { <p role="alert" class="error">{{ error() }}</p> }
      </section>
    }
  `,
})
export class HomeChoice implements OnInit {
  private readonly api = inject(Api);
  readonly page = input.required<Page>();
  /** Changes of this page are not live yet: the server would refuse them once the live page changes. */
  readonly waiting = input(false);
  /** Whether this person may make those changes live. */
  readonly canApply = input(false);
  readonly chosen = output();
  protected readonly mayChoose = mayPublish(inject(Auth).user()?.role);
  protected readonly isHome = linkedSignal(() => this.page().isHome);
  protected readonly home = signal<HomePage | null | undefined>(undefined);
  protected readonly busy = signal(false);
  protected readonly error = signal("");

  ngOnInit(): void {
    if (this.isHome() || !this.mayChoose) return;
    // Without its title the note still says what happens to it.
    readHomePage(this.api).then(
      (home) => this.home.set(home),
      () => {},
    );
  }

  protected async choose(): Promise<void> {
    this.busy.set(true);
    this.error.set("");
    try {
      await makeHomePage(this.api, this.page().id);
      this.isHome.set(true);
      this.chosen.emit();
    } catch (err) {
      this.error.set(errorMessage(err, "Could not make this the home page."));
    } finally {
      this.busy.set(false);
    }
  }
}
