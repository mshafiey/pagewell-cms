const PATH_OR_PHONE = /^(\/(?!\/)[^\s\\\p{Cc}\p{Cf}]{0,499}|tel:\+?\d{3,15})$/u;
const DOMAIN_FIRST = /^([a-z0-9-]+\.)+[a-z]{2,}([/?#]|$)/i;
const WEB_ADDRESS = /^https?:\/\/[^/?#@\s]+([/?#][^\s\p{Cc}\p{Cf}]*)?$/iu;
const DOMAIN = /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

/**
 * The address to store for what a person typed or pasted: a path of this site, a phone number or a web
 * address ("example.com" gets its https://). Null for anything else, so one bad link in a pasted text
 * loses only the link; the server checks every address again.
 */
export function linkAddress(raw: string): string | null {
  const text = raw.trim();
  if (PATH_OR_PHONE.test(text)) return text;
  const full = DOMAIN_FIRST.test(text) ? `https://${text}` : text;
  if (full.length > 2000 || !WEB_ADDRESS.test(full) || !URL.canParse(full)) return null;
  return DOMAIN.test(new URL(full).hostname) ? full : null;
}
