import type { Routes } from "@angular/router";
import { signedIn } from "./core/auth.guard";

export const routes: Routes = [
  { path: "login", loadComponent: () => import("./sign-in/login").then((m) => m.Login), title: "Sign in" },
  {
    path: "login/recovery",
    loadComponent: () => import("./sign-in/recovery").then((m) => m.Recovery),
    title: "Use a recovery code",
  },
  { path: "setup", loadComponent: () => import("./sign-in/setup").then((m) => m.Setup), title: "Set up" },
  {
    path: "",
    canActivate: [signedIn],
    loadComponent: () => import("./shell/shell").then((m) => m.Shell),
    children: [
      { path: "", loadComponent: () => import("./shell/home").then((m) => m.Home), title: "Pagewell admin" },
    ],
  },
  { path: "**", redirectTo: "" },
];
