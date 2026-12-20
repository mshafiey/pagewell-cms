import { defineConfig } from "@pagewell/cli";

// Where the site runs and which plugins it has. No secrets here: they come from the environment.
export default defineConfig({
  platform: "{{platform}}",
  plugins: [],
});
