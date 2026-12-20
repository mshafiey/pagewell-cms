import type { Assets } from "@pagewell/core/ports";
import type { Fetcher } from "./bindings.js";

// The assets binding answers any origin; this one only names the file.
const ORIGIN = "https://assets.invalid/";
// Plain relative names only: no `..`, no backslash, no hidden file, no leading slash.
const SAFE = /^(?!.*(?:^|\/)\.)[A-Za-z0-9._/-]+$/;

/** The `Assets` port over the Workers static assets binding; `folder` is a sub-folder like `admin/`. */
export function bindingAssets(binding: Fetcher, folder = ""): Assets {
  return {
    async read(path) {
      if (!SAFE.test(path) || path.startsWith("/")) return null;
      const res = await binding.fetch(new Request(`${ORIGIN}${folder}${path}`));
      return res.ok ? res.arrayBuffer() : null;
    },
  };
}
