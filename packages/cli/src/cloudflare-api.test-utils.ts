export const NAME = "site";
export const REPO = "me/my-site";
export const ACCOUNT = "/accounts/acc";
export const WORKER = `${ACCOUNT}/workers/scripts/${NAME}`;

export const workerOf = (repo: string) => ({ bindings: [{ name: "SITE_REPO", text: repo }] });

/** What an account has after the first deploy. */
export const FULL = {
  [`${ACCOUNT}/d1/database`]: [{ uuid: "db", name: NAME }],
  [`${ACCOUNT}/r2/buckets`]: { buckets: [{ name: `${NAME}-media` }] },
  [`${ACCOUNT}/storage/kv/namespaces`]: [{ id: "kv", title: NAME }],
  [`${ACCOUNT}/challenges/widgets`]: [{ sitekey: "key", name: NAME }],
  [`${ACCOUNT}/challenges/widgets/key`]: { sitekey: "key", secret: "secret" },
  [`${WORKER}/settings`]: workerOf(REPO),
  [`${WORKER}/secrets`]: [{ name: "PAGEWELL_SECRET" }],
};

const EMPTY = {
  "/accounts": [{ id: "acc" }],
  [`${ACCOUNT}/workers/subdomain`]: { subdomain: "me" },
  // Cloudflare's search by name also finds a part of a name.
  [`${ACCOUNT}/d1/database`]: [{ uuid: "other", name: `${NAME}-old` }],
  [`${ACCOUNT}/r2/buckets`]: { buckets: [{ name: `${NAME}-media-old` }] },
  [`${ACCOUNT}/storage/kv/namespaces`]: [],
  [`${ACCOUNT}/challenges/widgets`]: [],
};

const MADE: Record<string, unknown> = {
  [`${ACCOUNT}/d1/database`]: { uuid: "new-db" },
  [`${ACCOUNT}/r2/buckets`]: {},
  [`${ACCOUNT}/storage/kv/namespaces`]: { id: "new-kv" },
  [`${ACCOUNT}/challenges/widgets`]: { sitekey: "new-key", secret: "new-secret" },
};

const failure = (status: number, code: number, message: string) =>
  Response.json({ success: false, errors: [{ code, message }] }, { status });

/** A Cloudflare account as a list of answers; "denied" is a 403. `made` has every call that makes something. */
export function fakeAccount(there: Record<string, unknown> = {}) {
  const made: [path: string, body: unknown][] = [];
  const reads: Record<string, unknown> = { ...EMPTY, ...there };
  const fetcher = async (url: string, init: { method: string; body?: string }) => {
    const { pathname } = new URL(url);
    const path = pathname.replace("/client/v4", "");
    const isPost = init.method === "POST";
    if (isPost) made.push([path, JSON.parse(init.body ?? "")]);
    const result = (isPost ? MADE : reads)[path];
    if (result === undefined) return failure(404, 10007, "not found");
    if (result === "denied") return failure(403, 10000, "denied");
    return Response.json({ success: true, result });
  };
  return { fetcher: fetcher as unknown as typeof fetch, made };
}
