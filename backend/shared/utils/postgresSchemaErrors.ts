/**
 * Detect Postgres "undefined table" (42P01) errors from deno_postgres and
 * similar drivers. Used by best-effort reads so unit tests and partial CI
 * schemas do not fail unrelated flows.
 */

export function postgresErrorFields(
  err: unknown,
): { code: string; message: string } | null {
  if (!err || typeof err !== "object") return null;

  const direct = err as { code?: unknown; message?: unknown };
  if (typeof direct.code === "string") {
    return {
      code: direct.code,
      message: typeof direct.message === "string" ? direct.message : "",
    };
  }

  const fields = (err as { fields?: { code?: unknown; message?: unknown } })
    .fields;
  const code = typeof fields?.code === "string" ? fields.code : "";
  const message = typeof fields?.message === "string" ? fields.message : "";
  if (!code && !message) return null;
  return { code, message };
}

export function isUndefinedTableError(err: unknown): boolean {
  const pg = postgresErrorFields(err);
  return pg?.code === "42P01";
}
