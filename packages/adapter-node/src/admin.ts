import { fileURLToPath } from "node:url";

/** The `dist` folder of the installed `@pagewell/admin`, or null when it is not installed. */
export function installedAdminDir(): string | null {
  try {
    return fileURLToPath(new URL("./dist/", import.meta.resolve("@pagewell/admin/package.json")));
  } catch {
    return null;
  }
}
