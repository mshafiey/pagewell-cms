import { RATE_LIMITS } from "../../packages/core/dist/ports/rate-limit.js";
import { startSite } from "../site.mjs";

/** One site for all tests of a run, with its owner signed in; `fixtures.ts` hands both to each test. */
export default async function setup(): Promise<() => Promise<void>> {
  // One owner clicks through every screen within a minute, faster than any person.
  for (const rule of Object.values(RATE_LIMITS) as { limit: number }[]) rule.limit = 100_000;
  const env = await startSite();
  await env.signedInSite();
  for (const title of ["Services", "Contact"]) {
    const translations = ["en", "fa"].map((locale) => ({
      locale,
      title,
      slug: title.toLowerCase(),
      blocks: [],
    }));
    const { id } = await env.api("POST", "pages", { translations });
    await env.api("POST", `pages/${id}/transition`, { to: "published" });
  }
  await env.useStarterTheme();
  process.env.SCREENS_ORIGIN = env.origin;
  process.env.SCREENS_STATE = JSON.stringify(await env.page.context().storageState());
  return () => env.close();
}
