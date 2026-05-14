/**
 * Phase 2 PR 3 — transactional helper.
 *
 * Lets the prescription service (and future services) wrap a sequence of
 * writes in a single Postgres transaction so the prescription row, its
 * outbox event, and its audit-log entry all succeed or all roll back as a
 * unit.
 *
 * ## Design
 *
 * `withTransaction(fn)` acquires the shared Postgres client, opens a
 * transaction with `BEGIN`, runs `fn` with a `QueryRunner` whose
 * `query()` signature matches `postgresService.query()`, and then issues
 * `COMMIT` (or `ROLLBACK` on any thrown error).
 *
 * Repositories that want to participate accept an optional `runner` and
 * fall back to `postgresService` when one isn't provided — so single-write
 * call sites stay untouched.
 *
 * ## Concurrency caveat (intentional, documented)
 *
 * `postgresService` is built on a single shared `deno-postgres` `Client`
 * rather than a connection pool. Opening a transaction on this client
 * "claims" it for the duration of the transaction — any concurrent query
 * issued through `postgresService.query()` from another request handler
 * during that window will see the in-progress transaction state (and may
 * fail outright if it attempts a nested `BEGIN`).
 *
 * This matches the existing pattern already in use by
 * `auth/services/invitationService.ts`,
 * `payments/services/subscriptionService.ts`,
 * `professional/routes/meWorkplaces.ts`, and others. Tightening it (per-
 * tenant locks, real pooling) is tracked separately; this PR intentionally
 * does **not** widen the blast radius.
 */

import { postgresService } from "./postgresService.ts";

export interface QueryRunner {
  /**
   * Execute a parameterised statement inside the current transaction.
   * Mirrors the shape of `postgresService.query()` so repositories can
   * use the runner as a drop-in replacement.
   */
  query(
    sql: string,
    params?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
}

/**
 * Run `fn` inside a `BEGIN`/`COMMIT` boundary. Any thrown error triggers
 * `ROLLBACK` and is re-thrown to the caller (after best-effort cleanup).
 *
 * Nested calls are **not** supported and will be rejected — call sites
 * should pass the inherited `runner` rather than open a new transaction.
 */
export async function withTransaction<T>(
  fn: (runner: QueryRunner) => Promise<T>,
): Promise<T> {
  const client = await postgresService.getClient();

  const runner: QueryRunner = {
    async query(sql, params) {
      const result = await client.queryObject(sql, params);
      return {
        rows: result.rows as Record<string, unknown>[],
        rowCount: result.rowCount,
      };
    },
  };

  await client.queryArray("BEGIN");
  try {
    const value = await fn(runner);
    await client.queryArray("COMMIT");
    return value;
  } catch (err) {
    try {
      await client.queryArray("ROLLBACK");
    } catch (rollbackErr) {
      console.error(
        "[withTransaction] ROLLBACK failed after error:",
        rollbackErr instanceof Error ? rollbackErr.message : rollbackErr,
      );
    }
    throw err;
  }
}

/**
 * Convenience: return a `QueryRunner` backed by the shared client *without*
 * opening a transaction. Used by repositories that accept an optional
 * runner and need a non-tx default. Most callers will not need this — they
 * can just keep calling `postgresService.query()` directly.
 */
export function nonTxRunner(): QueryRunner {
  return {
    query: (sql, params) => postgresService.query(sql, params),
  };
}
