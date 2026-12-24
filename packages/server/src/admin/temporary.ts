import type { CoreConfig } from "@pagewell/core/ports";
import type { Role, TemporaryThings } from "@pagewell/schemas";

/** The free addresses of hosts. The dot in front matters: `workers.dev.example.com` is somebody's own name. */
const STARTER_ADDRESSES = [".workers.dev"];

/** The reminder on "Your site": only the owner can change these two things, so only the owner is told. */
export function temporaryThings(
  { adminOrigin, sharedEmail }: Pick<CoreConfig, "adminOrigin" | "sharedEmail">,
  role: Role,
): TemporaryThings {
  if (role !== "owner") return { address: false, email: false };
  const host = URL.canParse(adminOrigin) ? new URL(adminOrigin).hostname : "";
  return {
    address: STARTER_ADDRESSES.some((end) => host.endsWith(end)),
    email: sharedEmail === true,
  };
}
