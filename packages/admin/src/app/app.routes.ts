import type { Routes } from "@angular/router";
import { isAppPage } from "./apps/app-page.guard";
import { knowsWho, onlyFor, signedIn } from "./core/auth.guard";
import { mayManageSettings, mayOrganise } from "./core/roles";
import { keepsUnsaved } from "./core/unsaved.guard";
import { firstVisitGuard, newSiteGuard } from "./features/welcome/welcome.guard";

export const routes: Routes = [
  { path: "login", loadComponent: () => import("./sign-in/login").then((m) => m.Login), title: "Sign in" },
  {
    path: "login/forgot",
    loadComponent: () => import("./sign-in/forgot").then((m) => m.Forgot),
    title: "Forgot password?",
  },
  {
    path: "login/recovery",
    loadComponent: () => import("./sign-in/recovery").then((m) => m.Recovery),
    title: "Use a recovery code",
  },
  // The pages of the links the server makes (`links.ts` in core).
  {
    path: "login/link",
    canActivate: [knowsWho],
    loadComponent: () => import("./sign-in/sign-in-link").then((m) => m.SignInLink),
    title: "Sign in with your link",
  },
  {
    path: "login/set-password",
    canActivate: [knowsWho],
    loadComponent: () => import("./sign-in/set-password").then((m) => m.SetPassword),
    title: "Choose your password",
  },
  {
    path: "oauth/authorize",
    canActivate: [signedIn],
    loadComponent: () => import("./oauth/consent").then((m) => m.Consent),
    title: "Connect an AI app",
  },
  { path: "setup", loadComponent: () => import("./sign-in/setup").then((m) => m.Setup), title: "Set up" },
  // The first setup of an empty site: full screen, before the menu. The parent's guard finishes first, so
  // `newSiteGuard` knows who is signed in.
  {
    path: "welcome",
    canActivate: [signedIn],
    children: [
      {
        path: "",
        canActivate: [newSiteGuard],
        loadComponent: () => import("./features/welcome/welcome-page").then((m) => m.WelcomePage),
        title: "Set up your website",
      },
    ],
  },
  // `editorUrl` of the AI's website tools. It fills the screen: no menu beside it.
  {
    path: "edit",
    canActivate: [signedIn],
    loadComponent: () => import("./features/edit/edit-page").then((m) => m.EditPage),
    title: "Edit my website",
  },
  {
    path: "",
    canActivate: [signedIn],
    loadComponent: () => import("./shell/shell").then((m) => m.Shell),
    children: [
      {
        path: "",
        canActivate: [firstVisitGuard],
        loadComponent: () => import("./features/dashboard/dashboard").then((m) => m.Dashboard),
        title: "Pagewell admin",
      },
      {
        path: "pages",
        loadComponent: () => import("./pages/pages-list").then((m) => m.PagesList),
        title: "Pages",
      },
      {
        path: "pages/trash",
        loadComponent: () => import("./content/content-trash").then((m) => m.ContentTrash),
        data: { kind: "pages" },
        title: "Trash",
      },
      { path: "pages/new", redirectTo: "/edit" },
      {
        path: "pages/:id",
        loadComponent: () => import("./pages/page-edit").then((m) => m.PageEdit),
        title: "Edit page",
      },
      { path: "apps", loadComponent: () => import("./apps/apps").then((m) => m.Apps), title: "Apps" },
      {
        path: "apps/:plugin/settings",
        loadComponent: () => import("./apps/app-settings").then((m) => m.AppSettings),
        title: "App settings",
      },
      {
        path: "apps/:plugin/inbox/:form",
        loadComponent: () => import("./apps/inbox").then((m) => m.Inbox),
        title: "Inbox",
      },
      {
        path: "apps/:plugin/:screen",
        canMatch: [isAppPage],
        loadComponent: () => import("./apps/app-page").then((m) => m.AppPage),
        canDeactivate: [keepsUnsaved],
      },
      {
        path: "apps/:plugin/:screen",
        loadComponent: () => import("./apps/screen-list").then((m) => m.ScreenList),
        title: "App",
      },
      {
        path: "apps/:plugin/:screen/trash",
        loadComponent: () => import("./apps/screen-trash").then((m) => m.ScreenTrash),
        title: "Trash",
      },
      {
        path: "apps/:plugin/:screen/:item",
        canMatch: [isAppPage],
        loadComponent: () => import("./apps/app-page").then((m) => m.AppPage),
        canDeactivate: [keepsUnsaved],
      },
      {
        path: "apps/:plugin/:screen/:item",
        loadComponent: () => import("./apps/screen-edit").then((m) => m.ScreenEdit),
        canDeactivate: [keepsUnsaved],
        title: "Edit item",
      },
      {
        path: "media",
        loadComponent: () => import("./features/media/media-library").then((m) => m.MediaLibrary),
        title: "Photos",
      },
      {
        path: "posts",
        loadComponent: () => import("./features/posts/post-list").then((m) => m.PostList),
        title: "Posts",
      },
      {
        path: "posts/new",
        loadComponent: () => import("./features/posts/post-editor").then((m) => m.PostEditor),
        canDeactivate: [keepsUnsaved],
        title: "New post",
      },
      {
        path: "posts/trash",
        loadComponent: () => import("./content/content-trash").then((m) => m.ContentTrash),
        data: { kind: "posts" },
        title: "Trash",
      },
      {
        path: "posts/:id",
        loadComponent: () => import("./features/posts/post-editor").then((m) => m.PostEditor),
        canDeactivate: [keepsUnsaved],
        title: "Edit post",
      },
      {
        path: "posts/:id/fields",
        loadComponent: () => import("./posts/post-fields").then((m) => m.PostFields),
        title: "Post fields",
      },
      {
        path: "approvals",
        loadComponent: () => import("./features/approvals/approvals-page").then((m) => m.ApprovalsPage),
        title: "Approvals",
      },
      // Also the AI's link to one waiting item (`?item=post:<id>`).
      {
        path: "approvals/review",
        loadComponent: () => import("./features/approvals/review-page").then((m) => m.ReviewPage),
        title: "Review",
      },
      {
        path: "messages",
        loadComponent: () => import("./features/messages/messages-page").then((m) => m.MessagesPage),
        title: "Messages",
      },
      {
        path: "business",
        loadComponent: () => import("./features/business/business-page").then((m) => m.BusinessPage),
        title: "Business and voice",
      },
      {
        path: "lists",
        loadComponent: () => import("./features/lists/lists-page").then((m) => m.ListsPage),
        title: "Lists",
      },
      {
        path: "connect-ai",
        loadComponent: () => import("./features/connect-ai/connect-ai-page").then((m) => m.ConnectAiPage),
        title: "Connect your AI",
      },
      {
        path: "get-found",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./features/seo/get-found-page").then((m) => m.GetFoundPage),
        title: "Get found",
      },
      {
        path: "audit",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./features/audit/audit-page").then((m) => m.AuditPage),
        title: "Activity log",
      },
      {
        path: "settings",
        loadComponent: () => import("./features/settings/settings-hub").then((m) => m.SettingsHub),
        title: "Settings",
      },
      {
        path: "settings/site",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./settings/settings-page").then((m) => m.SettingsPage),
        canDeactivate: [keepsUnsaved],
        title: "Site and languages",
      },
      {
        path: "settings/menus",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./menus/menus").then((m) => m.Menus),
        canDeactivate: [keepsUnsaved],
        title: "Menus",
      },
      {
        path: "taxonomy",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./features/taxonomy/taxonomy-page").then((m) => m.TaxonomyPage),
        title: "Categories",
      },
      {
        path: "redirects",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./features/redirects/redirects-page").then((m) => m.RedirectsPage),
        title: "Redirects",
      },
      {
        path: "settings/connections",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./settings/connections-page").then((m) => m.ConnectionsPage),
        canDeactivate: [keepsUnsaved],
        title: "Connections",
      },
      {
        path: "users",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./features/users/users-page").then((m) => m.UsersPage),
        canDeactivate: [keepsUnsaved],
        title: "Team",
      },
      // The security emails link here.
      {
        path: "account",
        loadComponent: () => import("./account/account").then((m) => m.MyAccount),
        canDeactivate: [keepsUnsaved],
        title: "My account",
      },
      // Addresses these screens had before.
      { path: "settings/search", redirectTo: "settings/connections" },
      { path: "settings/copy", redirectTo: "settings/site" },
      { path: "settings/apps", redirectTo: "apps" },
      // Addresses of the first Pagewell.
      { path: "designer", redirectTo: "/edit" },
      { path: "look", redirectTo: "/edit" },
      { path: "appearance", redirectTo: "/edit" },
      { path: "menus", redirectTo: "/edit" },
      { path: "photos", redirectTo: "media" },
      { path: "settings/categories", redirectTo: "taxonomy" },
      { path: "settings/old-addresses", redirectTo: "redirects" },
      { path: "settings/people", redirectTo: "users" },
      { path: "activity", redirectTo: "audit" },
      {
        path: "webhook",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./webhook/webhook").then((m) => m.Webhook),
        title: "Webhook",
      },
    ],
  },
  { path: "**", redirectTo: "" },
];
