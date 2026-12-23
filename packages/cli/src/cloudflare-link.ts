import type { Deps, IssuedLink } from "@pagewell/core";
import { type Db, loginLinks } from "@pagewell/core/db";
import { activeAccounts, applyStatements, withAccountCopy } from "./cloudflare-site.js";
import { CliError } from "./config.js";
import type { Out } from "./site.js";
import { guard, literal, tableStatements } from "./sql-rows.js";
import { projectWrangler, type Target, type Wrangler } from "./wrangler.js";

/** The address in the Cloudflare template, until the owner sets the real one. */
const PLACEHOLDER = "https://example.com";
/** Where `wrangler dev` answers when its config names no port. */
const DEV_PORT = 8787;
/** This computer's clock sets the end of a link, so it must be about right. */
const MAX_CLOCK_SECONDS = 5 * 60;

/** Where the admin of this site answers. The live one is the `PUBLIC_URL` that the Worker uses too. */
async function originOf(wrangler: Wrangler): Promise<string> {
  const { vars, dev } = await wrangler.config();
  if (wrangler.target === "local") return `http://localhost:${dev.port ?? DEV_PORT}`;
  const url = typeof vars.PUBLIC_URL === "string" ? URL.parse(vars.PUBLIC_URL.trim()) : null;
  if (url?.protocol !== "https:" || url.origin === PLACEHOLDER)
    throw new CliError(
      1,
      "PUBLIC_URL in the vars of the Wrangler config is not the https address of your site. Set it and run: npm run deploy",
    );
  return url.origin;
}

/**
 * The one link in `db`, with its audit row if it has one, for the real site. The first statement stops the file unless
 * two things hold there. `owners`: a setup link needs a site without an owner, a reset link that very owner. `clock`:
 * the site's clock and this computer's agree. The older link of the same kind ends, as in core's `issueLink`.
 * `check` asks the site afterwards what happened.
 */
export async function linkStatements(db: Db): Promise<{ statements: string[]; check: string }> {
  const [link] = await db.select().from(loginLinks);
  if (!link) throw new Error("this database has no link");
  const { id, userId, purpose, createdAt } = link;
  const anOwner = `EXISTS (SELECT 1 FROM users u JOIN user_roles r ON r.user_id = u.id
    WHERE r.role_id = 'owner' AND u.status = 'active'${userId ? ` AND u.id = ${literal(userId)}` : ""})`;
  const owners = userId ? anOwner : `NOT ${anOwner}`;
  const clock = `abs(unixepoch('now') - unixepoch(${literal(createdAt)})) < ${MAX_CLOCK_SECONDS}`;
  const statements = [
    guard(`${owners} AND ${clock}`),
    `DELETE FROM login_links WHERE (purpose = ${literal(purpose)} AND user_id IS ${literal(userId)})
     OR expires_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    ...(await tableStatements(db, "audit_log")),
    ...(await tableStatements(db, "login_links")),
  ];
  const check = `SELECT EXISTS (SELECT 1 FROM login_links WHERE id = ${literal(id)}) AS done,
    ${owners} AS owners, ${clock} AS clock`;
  return { statements, check };
}

type State = { done: number; owners: number; clock: number };

/** Why there is no link, and what to do. `failure` is Wrangler's own reason. */
function whyNoLink(state: State | undefined, failure: Error | null): string {
  if (state && !state.clock)
    return "The clock of this computer and the clock of the site differ by 5 minutes or more. Set this computer's clock and run the same command again.";
  if (state && !state.owners)
    return "The owner account of the site changed in the meantime. Run the same command again to see what is there now.";
  return `${failure?.message ?? "It did not arrive on the site."}\nRun the same command again.`;
}

/**
 * Makes a one-time link for a site on Cloudflare with `make`, one of core's functions (ADR 0035). Only the row with the
 * hash of the token leaves this process; the token is in the returned address and nowhere else.
 */
export async function cloudflareLink<T extends IssuedLink | null>(
  dir: string,
  out: Out,
  target: Target,
  make: (deps: Deps) => Promise<T>,
): Promise<T> {
  const wrangler = projectWrangler(dir, target);
  const publicUrl = await originOf(wrangler);
  const accounts = await activeAccounts(wrangler);
  return withAccountCopy({ dir, out, accounts, publicUrl }, async ({ deps }, folder) => {
    const link = await make(deps);
    if (!link) return link;
    const { statements, check } = await linkStatements(deps.db);
    const failure = await applyStatements(wrangler, folder, statements);
    const [state] = await wrangler.query<State>(check).catch(() => []);
    if (state?.done) return link;
    throw new CliError(1, `No link was made. ${whyNoLink(state, failure)}`);
  });
}
