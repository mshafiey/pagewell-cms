import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { userRoles, users } from "@pagewell/core/db";
import { CliError } from "./config.js";
import type { OpenSite, Out } from "./site.js";
import { withSite } from "./tasks.js";
import { withTempFolder } from "./temp-folder.js";
import type { Wrangler } from "./wrangler.js";

// How a command changes a site on Cloudflare (ADR 0035): core's own functions work on a throwaway site on this
// computer that has the accounts of the real one, then the rows they wrote go over as one SQL file.

/** An active account of the site. */
export type Account = {
  id: string;
  username: string;
  email: string | null;
  createdAt: string;
  owner: 0 | 1;
};

/** The active accounts of the site. Fails with the next step while the site has no tables. */
export async function activeAccounts(wrangler: Wrangler): Promise<Account[]> {
  try {
    return await wrangler.query<Account>(
      `SELECT id, username, email, created_at AS createdAt, EXISTS (SELECT 1 FROM user_roles
       WHERE user_id = users.id AND role_id = 'owner') AS owner FROM users WHERE status = 'active'`,
    );
  } catch (error) {
    if (!(error as Error).message.includes("no such table")) throw error;
    const command = wrangler.target === "remote" ? "npm run deploy" : "npm run dev";
    throw new CliError(1, `The database of this site has no tables yet. Run first: ${command}`);
  }
}

type Copy = { dir: string; out: Out; accounts: readonly Account[]; publicUrl: string };

/**
 * Opens a throwaway site with these accounts. Its secret is random: the real one stays on Cloudflare, so nothing made
 * here may depend on it.
 */
export function withAccountCopy<T>(
  { dir, out, accounts, publicUrl }: Copy,
  task: (site: OpenSite, folder: string) => Promise<T>,
): Promise<T> {
  return withTempFolder((folder) => {
    const env = {
      NODE_ENV: "production",
      PAGEWELL_DATA_DIR: folder,
      PAGEWELL_SECRET: randomUUID() + randomUUID(),
      PUBLIC_URL: publicUrl,
    };
    return withSite(dir, env, out, async (site) => {
      for (const { owner, ...account } of accounts) {
        await site.deps.db.insert(users).values({ ...account, displayName: account.username });
        if (owner) await site.deps.db.insert(userRoles).values({ userId: account.id, roleId: "owner" });
      }
      return task(site, folder);
    });
  });
}

/**
 * Applies the statements as one file: the local D1 writes all of it or nothing, and Wrangler promises the same for
 * the live one. An error is returned, not thrown: it can also be a
 * lost connection after the work was done, so the caller looks at the site.
 */
export async function applyStatements(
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
