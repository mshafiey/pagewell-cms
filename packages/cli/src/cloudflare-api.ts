import { CliError } from "./config.js";

const API = "https://api.cloudflare.com/client/v4";

type Answer = { success: boolean; result: unknown; errors?: { code: number; message?: string }[] };

/** One request to Cloudflare's API: a GET, or a POST (or `method`) with `body`. */
export type Cloudflare = <T>(path: string, body?: object, method?: "POST" | "PUT") => Promise<T>;

export class CloudflareError extends CliError {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(1, message);
  }
}

/** The token stays inside and is in no message. */
export function cloudflareApi(token: string, fetcher: typeof fetch = fetch): Cloudflare {
  return async <T>(path: string, body?: object, write: "POST" | "PUT" = "POST") => {
    const method = body ? write : "GET";
    const res = await fetcher(`${API}${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      ...(body && { body: JSON.stringify(body) }),
    });
    const answer = (await res.json().catch(() => null)) as Answer | null;
    if (res.ok && answer?.success) return answer.result as T;
    const why = answer?.errors?.map((e) => `${e.code} ${e.message ?? ""}`).join("; ");
    throw new CloudflareError(
      `Cloudflare ${method} ${path} failed: ${why || `HTTP ${res.status}`}`,
      res.status,
    );
  };
}

/** What Cloudflare has under this path, or null when it is not there. Any other failure stops, also "not allowed". */
export async function getOrNull<T>(cf: Cloudflare, path: string): Promise<T | null> {
  try {
    return await cf<T>(path);
  } catch (error) {
    if (error instanceof CloudflareError && error.status === 404) return null;
    throw error;
  }
}
