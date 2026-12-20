import { createWorker } from "@pagewell/adapter-cloudflare";
import config from "../pagewell.config";

// The site's Worker: the public site, /admin, the admin API and /mcp, plus the cron jobs.
export default createWorker({ plugins: config.plugins ?? [] });
