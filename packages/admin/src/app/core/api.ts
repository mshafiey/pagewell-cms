/** The problems the server found per place in what was sent, like `texts.0.about`. */
export type FieldProblems = Record<string, string[]>;

/** An admin API answer that was not 2xx: the HTTP status and the server's safe code and message. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: FieldProblems = {},
  ) {
    super(message);
  }
}

type ErrorBody = { error?: { code?: unknown; message?: unknown; fields?: FieldProblems } };

/** The server's message when it sent one, else `fallback`. Network errors and 5xx get the fallback. */
export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof ApiError && err.status < 500 && err.message ? err.message : fallback;
}

/** One line per problem of a refused save, `placeOf` naming the place in the words of the screen. */
export const problemLines = (err: unknown, placeOf: (path: string) => string): string[] =>
  Object.entries(err instanceof ApiError ? err.fields : {}).map(([path, messages]) =>
    [placeOf(path), messages[0]].filter(Boolean).join(": "),
  );

/** The first problem the server found in this place of what was sent (`slug`), or in a part of it (`slug.0`). */
export function problemOf(err: unknown, place: string): string {
  const found = Object.entries(err instanceof ApiError ? err.fields : {}).find(
    ([path]) => path === place || path.startsWith(`${place}.`),
  );
  return found?.[1][0] ?? "";
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = (await response.json().catch(() => ({}))) as ErrorBody;
  const code = typeof body.error?.code === "string" ? body.error.code : "error";
  const message = typeof body.error?.message === "string" ? body.error.message : "";
  return new ApiError(response.status, code, message, body.error?.fields);
}

type Fetch = (input: string, init: RequestInit) => Promise<Response>;

/**
 * The only place that talks HTTP to the admin API: same origin, the session cookie, JSON both ways.
 * `onUnauthorized` runs on a 401, so an ended session sends the person back to sign in.
 */
export class Api {
  onUnauthorized: () => void = () => {};

  constructor(private readonly fetcher: Fetch = (input, init) => fetch(input, init)) {}

  get<T>(path: string): Promise<T> {
    return this.send<T>("GET", path);
  }

  post<T>(path: string, body: unknown = {}): Promise<T> {
    return this.send<T>("POST", path, body);
  }

  put<T>(path: string, body: unknown = {}): Promise<T> {
    return this.send<T>("PUT", path, body);
  }

  delete<T>(path: string): Promise<T> {
    return this.send<T>("DELETE", path);
  }

  /** A file's raw bytes as the body (no multipart, so the server spends less CPU), typed as the file. */
  upload<T>(method: "POST" | "PUT", path: string, file: Blob): Promise<T> {
    return this.request<T>(method, path, { "content-type": file.type || "application/octet-stream" }, file);
  }

  private send<T>(method: string, path: string, body?: unknown): Promise<T> {
    if (body === undefined) return this.request<T>(method, path);
    return this.request<T>(method, path, { "content-type": "application/json" }, JSON.stringify(body));
  }

  private async request<T>(
    method: string,
    path: string,
    headers: Record<string, string> = {},
    body?: BodyInit,
  ): Promise<T> {
    const init: RequestInit = {
      method,
      credentials: "same-origin",
      headers: { accept: "application/json", ...headers },
      ...(body !== undefined && { body }),
    };
    const response = await this.fetcher(`/api/admin/${path.replace(/^\/+/, "")}`, init);
    if (!response.ok) {
      const error = await toApiError(response);
      if (response.status === 401) this.onUnauthorized();
      throw error;
    }
    return (response.status === 204 ? undefined : await response.json()) as T;
  }
}
