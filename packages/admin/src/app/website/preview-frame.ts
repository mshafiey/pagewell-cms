import { ChangeDetectionStrategy, Component, computed, inject, input } from "@angular/core";
import { DomSanitizer } from "@angular/platform-browser";

/** This screen only looks: no link to follow, no buttons for editing by hand, and a section visitors do not see is pale. */
const LOOK_ONLY =
  "<style>a{pointer-events:none}.pw-add,.pw-noph{display:none}.pw-hid{opacity:.4}</style></head>";

/**
 * One drawn page in a frame that runs no script (`sandbox` without `allow-scripts`). The frame keeps the
 * admin's origin so the theme's fonts load and a click on a link can be stopped: it would open the live site.
 */
@Component({
  selector: "pw-preview-frame",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host {
      display: block;
    }
    iframe {
      display: block;
      inline-size: 100%;
      block-size: 75vh;
      margin-inline: auto;
      background: #fff;
      border: 1px solid var(--border);
      border-radius: var(--radius);
    }
    iframe.phone {
      inline-size: 390px;
      max-inline-size: 100%;
    }
  `,
  template: `
    <iframe title="Preview of the page" sandbox="allow-same-origin" [class.phone]="phone()" [srcdoc]="safe()" (load)="stopLinks($event)"></iframe>
  `,
})
export class PreviewFrame {
  private readonly sanitizer = inject(DomSanitizer);
  readonly html = input.required<string>();
  readonly phone = input(false);
  // The server drew this page from checked parts, and the sandbox runs none of its scripts.
  protected readonly safe = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(this.html().replace("</head>", LOOK_ONLY)),
  );

  protected stopLinks(event: Event): void {
    const { contentDocument } = event.target as HTMLIFrameElement;
    contentDocument?.addEventListener("click", (click) => {
      if ((click.target as Element).closest("a")) click.preventDefault();
    });
  }
}
