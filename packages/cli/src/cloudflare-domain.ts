import { type Cloudflare, getOrNull } from "./cloudflare-api.js";
import { CliError } from "./config.js";

// The own domain of a site (ADR 0092). Wrangler connects it, and in a workflow it takes a name from another Worker or
// replaces a DNS record without a question. So everything is looked at here before.

const DOMAIN = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/;

export function checkDomainName(domain: string) {
  if (!DOMAIN.test(domain) || domain.endsWith(".workers.dev"))
    throw new CliError(
      2,
      `"${domain}" is not a domain of yours. Write it like example.com or shop.example.com.`,
    );
}

/** The admin of a site with its own domain has its own address too, as in the first Pagewell (ADR 0100). */
export const adminHostOf = (domain: string) => `admin.${domain.replace(/^www\./, "")}`;

type Zone = { id: string; name: string; status: string };

/** The zone in this account that holds the name: the name itself or a parent of it. */
async function zoneOf(cf: Cloudflare, accountId: string, domain: string): Promise<Zone> {
  const labels = domain.split(".");
  for (let i = 0; i < labels.length - 1; i++) {
    const name = labels.slice(i).join(".");
    const [zone] = await cf<Zone[]>(`/zones?name=${name}&account.id=${accountId}`);
    if (!zone) continue;
    if (zone.status === "active") return zone;
    throw new CliError(1, `The domain ${zone.name} is not active in Cloudflare yet (${zone.status}).`);
  }
  throw new CliError(
    1,
    `The domain ${domain} is not in this Cloudflare account, or the token has no right Zone: Read for it.`,
  );
}

/** Whether a route like `*.example.com/*` catches the name: its Worker would answer in place of the site. */
function catches(pattern: string, domain: string): boolean {
  const host = pattern.replace(/^https?:\/\//, "").split("/")[0] ?? "";
  return host.startsWith("*") ? domain.endsWith(host.slice(1)) : host === domain;
}

/** Stops unless the name is free or this Worker has it already. Changes nothing. */
export async function checkDomain(
  cf: Cloudflare,
  { accountId, worker, domain }: { accountId: string; worker: string; domain: string },
): Promise<void> {
  checkDomainName(domain);
  const zone = await zoneOf(cf, accountId, domain);
  const path = `/accounts/${accountId}/workers/domains?hostname=${domain}`;
  const [used] = ((await getOrNull<{ hostname: string; service: string }[]>(cf, path)) ?? []).filter(
    ({ hostname }) => hostname === domain,
  );
  if (used && used.service !== worker)
    throw new CliError(
      1,
      `The domain ${domain} belongs to the Worker "${used.service}". Nothing was changed.`,
    );
  const routes = await cf<{ pattern: string; script?: string }[]>(`/zones/${zone.id}/workers/routes`);
  const route = routes.find(({ pattern, script }) => script !== worker && catches(pattern, domain));
  if (route)
    throw new CliError(1, `The route ${route.pattern} in Cloudflare catches ${domain}. Remove it first.`);
  if (used) return;
  const records = await cf<{ type: string }[]>(`/zones/${zone.id}/dns_records?name=${domain}&per_page=100`);
  const site = records.find(({ type }) => ["A", "AAAA", "CNAME"].includes(type));
  if (site)
    throw new CliError(
      1,
      `${domain} has a DNS record (${site.type}): another website may use it. Remove the record in Cloudflare first.`,
    );
}
