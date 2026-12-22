import { ChangeDetectionStrategy, Component, inject, input, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { listApps } from "../apps/apps.api";
import { Api } from "../core/api";
import { postFieldsApps } from "./post-fields.api";

/** The way to the fields that apps add to a post; nothing when no app that is on adds any. */
@Component({
  selector: "pw-post-fields-link",
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (some()) { <p><a [routerLink]="['/posts', postId(), 'fields']">Fields from apps</a></p> }`,
})
export class PostFieldsLink {
  readonly postId = input.required<string>();
  protected readonly some = signal(false);

  constructor() {
    void listApps(inject(Api)).then(
      (apps) => this.some.set(postFieldsApps(apps).length > 0),
      () => this.some.set(false),
    );
  }
}
