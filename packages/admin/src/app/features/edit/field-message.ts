// What a refused change says, in the words of the field it was about (31.11).

import { ApiError } from "../../core/api";

/** "Required" says more than "A change could not be made, see the list". */
export function fieldMessage(err: unknown): string | undefined {
  const fields = err instanceof ApiError ? err.fields : {};
  const first = Object.values(fields)[0]?.[0];
  if (!first) return undefined;
  return first.startsWith("Required") ? "This text cannot be empty. Write something, or undo." : first;
}
