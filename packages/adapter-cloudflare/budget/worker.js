// The Worker the budget check bundles: the adapter with one plugin, as a generated project has it.
import { analytics } from "@pagewell/plugin-analytics";
import { createWorker } from "../dist/index.js";

export default createWorker({ plugins: [analytics] });
