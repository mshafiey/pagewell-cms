import type { CoreConfig } from "../../ports/platform.js";
import { hex, hmac, utf8 } from "../auth/crypto.js";

/**
 * The key that proves to search engines that a message about changed pages is from this site (ADR 0104). Made from the
 * site's secret, so there is nothing to set up or store, and nobody can guess it. It does not give the secret away.
 */
export async function searchKey({ authSecret }: Pick<CoreConfig, "authSecret">, siteOrigin: string) {
  return hex(await hmac(utf8(authSecret), utf8(`indexnow ${siteOrigin}`))).slice(0, 32);
}
