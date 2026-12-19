/** Stable error codes. Clients switch on `code`, never on `message`. */
export const ERROR_STATUS = {
  validation: 400,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  rate_limited: 429,
  internal: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;
export type FieldErrors = Record<string, string[]>;

export class AppError extends Error {
  override readonly name = "AppError";
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly fields?: FieldErrors,
  ) {
    super(message);
    this.status = ERROR_STATUS[code];
  }
}

export type ErrorBody = { error: { code: ErrorCode; message: string; fields?: FieldErrors } };
export type ErrorResponse = { status: number; body: ErrorBody };

type ZodLikeError = { name: "ZodError"; issues: { path: PropertyKey[]; message: string }[] };

// Duck-typed so core does not need its own zod dependency (schemas owns zod).
function isZodError(err: unknown): err is ZodLikeError {
  return (
    err instanceof Error && err.name === "ZodError" && Array.isArray((err as Partial<ZodLikeError>).issues)
  );
}

// Path keys can come from user input (record keys like `__proto__`): collect in a Map,
// then `Object.fromEntries` creates own properties only.
function zodFields(err: ZodLikeError): FieldErrors {
  const fields = new Map<string, string[]>();
  for (const issue of err.issues) {
    const key = issue.path.map(String).join(".") || "_";
    fields.set(key, [...(fields.get(key) ?? []), issue.message]);
  }
  return Object.fromEntries(fields);
}

const INTERNAL: ErrorResponse = {
  status: 500,
  body: { error: { code: "internal", message: "Internal error" } },
};

/**
 * Maps any thrown value to a safe HTTP error. Unknown errors (and AppError "internal")
 * become a generic 500: their message, stack and any SQL never reach the client
 * (log them with the request id).
 */
export function toErrorResponse(err: unknown): ErrorResponse {
  if (err instanceof AppError && err.code !== "internal") {
    const error = { code: err.code, message: err.message, ...(err.fields && { fields: err.fields }) };
    return { status: err.status, body: { error } };
  }
  if (isZodError(err)) {
    const error = { code: "validation" as const, message: "Invalid input", fields: zodFields(err) };
    return { status: 400, body: { error } };
  }
  return INTERNAL;
}
