import { CliError } from "./config.js";

/** Cloudflare's names for a part of the world; D1 and R2 take the same ones. */
const REGIONS = ["weur", "eeur", "apac", "oc", "wnam", "enam"];

export function checkRegion(region: string) {
  if (!REGIONS.includes(region)) throw new CliError(2, `A region is one of: ${REGIONS.join(", ")}.`);
}

const OF_TIME_ZONE: Record<string, string> = {
  Europe: "weur",
  Africa: "weur",
  Asia: "apac",
  Australia: "oc",
  Pacific: "oc",
};

/** The region near this computer, or undefined: then Cloudflare takes one near the machine of the deploy. */
export function regionHere(
  timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone,
): string | undefined {
  return OF_TIME_ZONE[timeZone.split("/")[0] ?? ""];
}
