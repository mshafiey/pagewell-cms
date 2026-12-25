import { inject } from "@angular/core";
import type { CanMatchFn } from "@angular/router";
import { adminPages } from "./apps.api";
import { InstalledApps } from "./installed-apps";

/**
 * True when the app draws this screen itself (ADR 0102); else the admin's ready screen opens. For routes of
 * `apps/:plugin/:screen`.
 */
export const isAppPage: CanMatchFn = async (_route, segments) => {
  const apps = inject(InstalledApps);
  // Nobody is signed in: the next guard asks for it, and the address is matched again after that.
  if (apps.list().length === 0) await apps.load().catch(() => {});
  const [, plugin, name] = segments;
  return adminPages(apps.list()).some((l) => l.plugin === plugin?.path && l.page.name === name?.path);
};
