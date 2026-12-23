import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { RouterLink } from "@angular/router";
import type { AuditEntry } from "@pagewell/schemas";
import { shortDate } from "../../shared/short-date";
import { Card } from "../../shared/ui/card";
import { Icon, type IconName } from "../../shared/ui/icon";
import { Tile, type Tint } from "../../shared/ui/tile";
import { activityWords } from "../audit/activity";

type Look = { icon: IconName; tint: Tint; text: string };

const look = (icon: Look["icon"], tint: Look["tint"], text: string): Look => ({ icon, tint, text });

/** Words for what an owner does most (22.12, UX round 1): the feed must not show names like `menu.create`. */
const PLAIN: Record<string, Look> = {
  "site.setup": look("home", "green", "Site set up"),
  "menu.create": look("pen", "blue", "Menu made"),
  "menu.update": look("pen", "blue", "Menu changed"),
  "menu.delete": look("file", "grey", "Menu deleted"),
  "media.create": look("file", "pink", "Photo added"),
  "media.update": look("pen", "pink", "Photo description changed"),
  "media.delete": look("file", "grey", "Photo deleted"),
  "category.create": look("file", "indigo", "Category made"),
  "category.update": look("pen", "blue", "Category changed"),
  "category.delete": look("file", "grey", "Category deleted"),
  "tag.create": look("file", "indigo", "Tag made"),
  "tag.update": look("pen", "blue", "Tag changed"),
  "tag.delete": look("file", "grey", "Tag deleted"),
  "redirect.create": look("redirect", "indigo", "Redirect made"),
  "redirect.update": look("redirect", "blue", "Redirect changed"),
  "redirect.delete": look("redirect", "grey", "Redirect deleted"),
  "design.save": look("pen", "blue", "Look changed (not live yet)"),
  "design.publish": look("redirect", "green", "New look put live"),
  "design.discard": look("file", "grey", "Look changes thrown away"),
  "site_draft.change": look("pen", "blue", "Website changed (test preview)"),
  "site_draft.apply": look("redirect", "green", "Changes applied to the website"),
  "site_draft.go_back": look("redirect", "teal", "Earlier version put in the test preview"),
  "post.delete": look("file", "grey", "Post deleted forever"),
  "page.delete": look("file", "grey", "Page deleted forever"),
  "user.reactivate": look("user", "green", "Person turned on again"),
  "oauth.revoke": look("key", "grey", "AI assistant disconnected"),
};

const LOOKS: Record<string, Look> = {
  "post.create": { icon: "pen", tint: "indigo", text: "Post created" },
  "post.update": { icon: "pen", tint: "blue", text: "Post edited" },
  "post.transition": { icon: "redirect", tint: "blue", text: "Post status changed" },
  "post.trash": { icon: "file", tint: "grey", text: "Post moved to trash" },
  "post.restore": { icon: "redirect", tint: "teal", text: "Post restored" },
  "page.create": { icon: "file", tint: "indigo", text: "Page created" },
  "page.update": { icon: "pen", tint: "blue", text: "Page edited" },
  "page.transition": { icon: "redirect", tint: "blue", text: "Page status changed" },
  "page.trash": { icon: "file", tint: "grey", text: "Page moved to trash" },
  "page.restore": { icon: "redirect", tint: "teal", text: "Page restored" },
  "page.set_home": { icon: "home", tint: "teal", text: "Home page set" },
  "settings.update": { icon: "gear", tint: "grey", text: "Settings changed" },
  "media.replace": look("photo", "pink", "Photo replaced"),
  "message.status": look("mail", "blue", "Message marked"),
  "message.delete": look("file", "grey", "Message deleted"),
  "form_entry.status": look("mail", "blue", "Answer to a form marked"),
  "auth.logout": look("logout", "grey", "Signed out"),
  "user.rename": look("user", "pink", "Person renamed"),
  "user.password_set": look("key", "green", "Password chosen"),
  "user.two_factor_reset": look("key", "orange", "Second step removed"),
  "preview_link.create": look("external", "indigo", "Preview link made"),
  "preview_link.answer": look("mail", "blue", "Answer on a preview link"),
  "preview_link.revoke": look("file", "grey", "Preview link ended"),
  "site.import": look("file", "cyan", "Content brought in"),
  "webhook.set": look("external", "blue", "Webhook set"),
  "webhook.remove": look("file", "grey", "Webhook removed"),
  "oauth.revoke_all": look("key", "grey", "AI assistants disconnected"),
  "user.invite": { icon: "user", tint: "pink", text: "User invited" },
  "user.change_role": { icon: "users", tint: "pink", text: "User role changed" },
  "user.deactivate": { icon: "logout", tint: "grey", text: "User deactivated" },
  "site.backup": { icon: "file", tint: "cyan", text: "Backup made" },
  "site.export": { icon: "file", tint: "cyan", text: "Site exported" },
  "oauth.grant": { icon: "sparkle", tint: "violet", text: "AI assistant connected" },
  "oauth.token_reuse": {
    icon: "key",
    tint: "orange",
    text: "AI app disconnected: old token reused",
  },
  "auth.login": { icon: "key", tint: "green", text: "Signed in" },
  ...PLAIN,
};

/** What an audit row looks like on the dashboard. */
export const activityLook = (action: string): Look => LOOKS[action] ?? activityWords(action);

/** Newest audit rows as a short feed, with a link to the full log. */
@Component({
  selector: "pw-dash-activity",
  host: { class: "block" },
  imports: [Icon, Card, Tile, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section pwPanel aria-labelledby="dash-activity">
      <div class="mb-3 flex items-center justify-between gap-2">
        <h2 id="dash-activity" class="font-semibold">Recent activity</h2>
        <a routerLink="/activity" class="text-sm font-medium text-primary hover:underline">See all</a>
      </div>
      <ul class="space-y-3" data-testid="activity">
        @for (r of rows(); track r.id) {
          <li class="flex items-center gap-3">
            <pw-tile size="sm" [tint]="r.look.tint"><pw-icon [name]="r.look.icon" /></pw-tile>
            <span class="min-w-0 flex-1 truncate text-sm">
              {{ r.look.text }}@if (r.viaAi) { <span class="text-fg-muted"> · AI</span> }
            </span>
            <time class="shrink-0 text-xs text-fg-muted" [attr.datetime]="r.createdAt">{{ when(r.createdAt) }}</time>
          </li>
        }
      </ul>
    </section>
  `,
})
export class DashActivity {
  protected readonly when = shortDate;
  readonly entries = input.required<AuditEntry[]>();
  protected readonly rows = computed(() =>
    this.entries()
      .slice(0, 6)
      .map((e) => ({ ...e, look: activityLook(e.action) })),
  );
}
