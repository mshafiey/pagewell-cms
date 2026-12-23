const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/** 26-char id in the shape `IdSchema` accepts (random, not time-ordered; sections and pages only need uniqueness). */
export function newBlockId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(26));
  return Array.from(bytes, (b) => CROCKFORD[b % 32]).join("");
}
