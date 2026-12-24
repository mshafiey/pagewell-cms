import { type ApplicationConfig, provideBrowserGlobalErrorListeners } from "@angular/core";
import { provideRouter, withComponentInputBinding, withPreloading } from "@angular/router";
import { routes } from "./app.routes";
import { Api } from "./core/api";
import { PreloadScreens } from "./core/preload";

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding(), withPreloading(PreloadScreens)),
    { provide: Api, useFactory: () => new Api() },
  ],
};
