import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Deps, IssuedLink } from "@pagewell/core";
import { type Db, loginLinks, userRoles, users } from "@pagewell/core/db";
import { CliError } from "./config.js";
import type { OpenSite, Out } from "./site.js";
import { guard, literal, tableStatements } from "./sql-rows.js";
import { withSite } from "./tasks.js";
import { withTempFolder } from "./temp-folder.js";
import { projectWrangler, type Target, type Wrangler } from "./wrangler.js";

// The owner's one-time links for a site on Cloudflare (ADR 0035): core's own functions make the link on a throwaway
// site on this computer that has the owners of the real one, then its row goes over as one SQL file.

/** The address in the Cloudflare template, until the owner sets the real one. */
const PLACEHOLDER = "https://example.com";
/** Where `wrangler dev` answers when its config names no port. */
const DEV_PORT = 8787;
/** This computer's clock sets the end of a link, so it must be about right. */
const MAX_CLOCK_SECONDS = 5 * 60;

type Addresses = { PUBLIC_URL: string; ADMIN_URL?: string };

/** The addresses of this site. The live ones are the vars that the Worker uses too. */
async function addressesOf(wrangler: Wrangler): Promise<Addresses> {
  const { vars, dev } = await wrangler.config();
  if (wrangler.target === "local") return { PUBLIC_URL: `http://localhost:${dev.port ?? DEV_PORT}` };
  const url = typeof vars.PUBLIC_URL === "string" ? URL.parse(vars.PUBLIC_URL.trim()) : null;
  if (url?.protocol !== "https:" || url.origin === PLACEHOLDER)
    throw new CliError(
      1,
      "PUBLIC_URL in the vars of the Wrangler config is not the https address of your site. Set it and run: npm run deploy",
    );
  const admin = typeof vars.ADMIN_URL === "string" ? vars.ADMIN_URL.trim() : "";
  return { PUBLIC_URL: url.origin, ...(admin && { ADMIN_URL: admin }) };
}

type Owner = { id: string; username: string; createdAt: string };

/** The active owners of the site. Fails with the next step while the site has no tables. */
async function activeOwners(wrangler: Wrangler): Promise<Owner[]> {
  try {
    return await wrangler.query<Owner>(
      `SELECT u.id, u.username, u.created_at AS createdAt FROM users u JOIN user_roles r ON r.user_id = u.id
       WHERE r.role_id = 'owner' AND u.status = 'active'`,
    );
  } catch (error) {
    if (!(error as Error).message.includes("no such table")) throw error;
    const command = wrangler.target === "remote" ? "npm run deploy" : "npm run dev";
    throw new CliError(1, `The database of this site has no tables yet. Run first: ${command}`);
  }
}

type Copy = { dir: string; out: Out; owners: readonly Owner[]; addresses: Addresses };

/**
 * Opens a throwaway site with these owners. Its secret is random: the real one stays on Cloudflare, so nothing made
 * here may depend on it.
 */
function withOwnerCopy<T>(
  { dir, out, owners, addresses }: Copy,
  task: (site: OpenSite, folder: string) => Promise<T>,
): Promise<T> {
  return withTempFolder((folder) => {
    const env = {
      NODE_ENV: "production",
      PAGEWELL_DATA_DIR: folder,
      PAGEWELL_SECRET: randomUUID() + randomUUID(),
      ...addresses,
    };
    return withSite(dir, env, out, async (site) => {
      for (const owner of owners) {
        await site.deps.db.insert(users).values({ ...owner, displayName: owner.username });
        await site.deps.db.insert(userRoles).values({ userId: owner.id, roleId: "owner" });
      }
      return task(site, folder);
    });
  });
}

/**
 * Applies the statements as one file: the local D1 writes all of it or nothing, and Wrangler promises the same for the
 * live one. An error is returned, not thrown: it can also be a lost connection after the work was done, so the caller
 * looks at the site.
 */
async function applyStatements(
  wrangler: Wrangler,
  folder: string,
  statements: readonly string[],
): Promise<Error | null> {
  const path = join(folder, "statements.sql");
  await writeFile(path, `${statements.join(";\n")};\n`, { mode: 0o600 });
  return wrangler.run("d1", "execute", "DB", "--yes", "--file", path).then(
    () => null,
    (error: Error) => error,
  );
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
  const addresses = await addressesOf(wrangler);
  const owners = await activeOwners(wrangler);
  return withOwnerCopy({ dir, out, owners, addresses }, async ({ deps }, folder) => {
    const link = await make(deps);
    if (!link) return link;
    const { statements, check } = await linkStatements(deps.db);
    const failure = await applyStatements(wrangler, folder, statements);
    const [state] = await wrangler.query<State>(check).catch(() => []);
    if (state?.done) return link;
    throw new CliError(1, `No link was made. ${whyNoLink(state, failure)}`);
  });
}
