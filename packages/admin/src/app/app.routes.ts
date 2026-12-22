import type { Routes } from "@angular/router";
import { knowsWho, onlyFor, signedIn } from "./core/auth.guard";
import { mayManageSettings, mayOrganise } from "./core/roles";
import { keepsUnsaved } from "./core/unsaved.guard";

export const routes: Routes = [
  { path: "login", loadComponent: () => import("./sign-in/login").then((m) => m.Login), title: "Sign in" },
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
  {
    path: "",
    canActivate: [signedIn],
    loadComponent: () => import("./shell/shell").then((m) => m.Shell),
    children: [
      { path: "", loadComponent: () => import("./shell/home").then((m) => m.Home), title: "Pagewell admin" },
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
        loadComponent: () => import("./apps/screen-edit").then((m) => m.ScreenEdit),
        canDeactivate: [keepsUnsaved],
        title: "Edit item",
      },
      // `editorUrl` of the AI's website tools.
      {
        path: "edit",
        loadComponent: () => import("./website/website").then((m) => m.Website),
        canDeactivate: [keepsUnsaved],
        title: "Edit my website",
      },
      {
        path: "photos",
        loadComponent: () => import("./media/photos").then((m) => m.Photos),
        title: "Photos",
      },
      {
        path: "posts",
        loadComponent: () => import("./posts/posts-list").then((m) => m.PostsList),
        title: "Posts",
      },
      {
        path: "posts/new",
        loadComponent: () => import("./posts/post-edit").then((m) => m.PostEdit),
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
        loadComponent: () => import("./posts/post-edit").then((m) => m.PostEdit),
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
        loadComponent: () => import("./approvals/approvals").then((m) => m.Approvals),
        title: "Approvals",
      },
      // The AI's link to one waiting item (`?item=post:<id>`): the list shows them all.
      { path: "approvals/review", redirectTo: "approvals" },
      {
        path: "messages",
        loadComponent: () => import("./messages/messages").then((m) => m.Messages),
        title: "Messages",
      },
      {
        path: "business",
        loadComponent: () => import("./business/business").then((m) => m.Business),
        title: "Business and voice",
      },
      {
        path: "business/edit",
        loadComponent: () => import("./business/business-edit").then((m) => m.BusinessEdit),
        canDeactivate: [keepsUnsaved],
        title: "Change Business and voice",
      },
      {
        path: "settings",
        loadComponent: () => import("./settings/settings").then((m) => m.SettingsHub),
        title: "Settings",
      },
      {
        path: "settings/site",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./settings/site-details").then((m) => m.SiteDetails),
        canDeactivate: [keepsUnsaved],
        title: "Name and languages",
      },
      {
        path: "settings/menus",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./menus/menus").then((m) => m.Menus),
        canDeactivate: [keepsUnsaved],
        title: "Menus",
      },
      {
        path: "settings/categories",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./topics/topics").then((m) => m.Topics),
        canDeactivate: [keepsUnsaved],
        title: "Categories and tags",
      },
      {
        path: "settings/old-addresses",
        canActivate: [onlyFor(mayOrganise)],
        loadComponent: () => import("./redirects/redirects").then((m) => m.Redirects),
        canDeactivate: [keepsUnsaved],
        title: "Old addresses",
      },
      {
        path: "settings/search",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./settings/search-and-ai").then((m) => m.SearchAndAi),
        canDeactivate: [keepsUnsaved],
        title: "Search engines and AI",
      },
      {
        path: "settings/people",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./people/people").then((m) => m.People),
        canDeactivate: [keepsUnsaved],
        title: "People",
      },
      // The security emails link here.
      {
        path: "account",
        loadComponent: () => import("./account/account").then((m) => m.MyAccount),
        canDeactivate: [keepsUnsaved],
        title: "My account",
      },
      {
        path: "settings/copy",
        canActivate: [onlyFor(mayManageSettings)],
        loadComponent: () => import("./settings/site-copy").then((m) => m.SiteCopy),
        title: "Download a copy",
      },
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
