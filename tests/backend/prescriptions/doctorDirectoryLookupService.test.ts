import { assertEquals, assertRejects } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { doctorDirectoryLookupService } from "../../../backend/modules/prescriptions/services/doctorDirectoryLookupService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withStubbedQuery(
  handler: (sql: string, params?: unknown[]) => unknown,
  fn: () => Promise<void> | void,
) {
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as { query: typeof original }).query = (
    sql: string,
    params?: unknown[],
  ) => Promise.resolve(handler(sql, params) as never);
  try {
    return fn();
  } finally {
    (postgresService as unknown as { query: typeof original }).query = original;
  }
}

Deno.test("doctorDirectoryLookupService rejects invalid email", testOpts, () => {
  assertRejects(
    () => doctorDirectoryLookupService.lookupByEmail("not-an-email"),
    Error,
    "Invalid email address",
  );
});

Deno.test("doctorDirectoryLookupService returns match by email", testOpts, async () => {
  await withStubbedQuery((sql, params) => {
    if (sql.includes("LOWER(TRIM(u.email))")) {
      assertEquals(params?.[0], "dr.test@mediloop.test");
      return {
        rows: [{
          id: "doc-1",
          full_name: "Dr Test",
          email: "dr.test@mediloop.test",
          city: "Luxembourg",
          address: "1 Rue Test",
          postal_code: "1234",
        }],
      };
    }
    return { rows: [] };
  }, async () => {
    const match = await doctorDirectoryLookupService.lookupByEmail(
      "Dr.Test@mediloop.test",
    );
    assertEquals(match?.id, "doc-1");
    assertEquals(match?.fullName, "Dr Test");
  });
});

Deno.test("doctorDirectoryLookupService returns null when not found", testOpts, async () => {
  await withStubbedQuery(() => ({ rows: [] }), async () => {
    const match = await doctorDirectoryLookupService.lookupByEmail(
      "missing@mediloop.test",
    );
    assertEquals(match, null);
  });
});
