/**
 * A short name for a site that a person can say to an AI app: "Motest" for the host `motest.example.com`.
 * From the address, because a new site's own name is often still the default, or long.
 */
export function siteShortName(host: string): string {
  const [label = ""] = host.replace(/^www\./, "").split(/[.:]/);
  const words = label.replaceAll("-", " ").trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
