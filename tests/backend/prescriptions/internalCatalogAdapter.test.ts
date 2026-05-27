import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { InternalCatalogAdapter } from "../../../backend/modules/prescriptions/medication/internalCatalogAdapter.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

type CapturedQuery = { sql: string; params: unknown[] };
function stubPostgresQuery(
  responder: (sql: string, params: unknown[]) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql: string, params?: unknown[]) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query = original;
    },
  };
}

const SAMPLE = {
  id: "med-uuid-1",
  code: "3400930000000",
  code_system: "CIP",
  name: "Amoxicillin 500mg",
  active_substance: "amoxicillin",
  dosage_form: "capsule",
  strength: "500mg",
  route: "oral",
  box_size: 30,
  unit: "capsule",
  generic_group_code: "GROUP-AMOX-500",
  is_generic: false,
  is_controlled: false,
  requires_secure_flow: false,
  country_code: "FR",
  reimbursement_rate: 65,
  is_active: true,
  source: "manual",
  metadata: { source_url: "https://example.fr" },
};

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.search — text query maps to ILIKE wildcard + clamps limit",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [SAMPLE] }));

    try {
      const adapter = new InternalCatalogAdapter();
      const results = await adapter.search({
        text: "Amox",
        countryCode: "FR",
        limit: 999, // should be clamped to 100
      });

      assertEquals(results.length, 1);
      assertEquals(results[0].name, "Amoxicillin 500mg");
      assertEquals(results[0].countryCode, "FR");
      assertEquals(results[0].genericGroupCode, "GROUP-AMOX-500");
      assertEquals(results[0].reimbursementRate, 65);

      const call = stub.captured[0];
      assertEquals(call.sql.includes("ILIKE"), true);
      assertEquals(call.sql.includes("ORDER BY name ASC"), true);
      assertEquals(call.params[0], "%Amox%");
      assertEquals(call.params[1], "FR");
      assertEquals(call.params[2], 100); // clamped
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.search — undefined limit defaults to 20",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const adapter = new InternalCatalogAdapter();
      await adapter.search({ text: "x" });

      const call = stub.captured[0];
      assertEquals(call.params[call.params.length - 1], 20);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.findByCode — finds active row by (code, codeSystem)",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [SAMPLE] }));

    try {
      const adapter = new InternalCatalogAdapter();
      const result = await adapter.findByCode("3400930000000", "CIP");

      assertEquals(result?.id, "med-uuid-1");
      const call = stub.captured[0];
      assertEquals(call.params, ["3400930000000", "CIP"]);
      assertEquals(call.sql.includes("is_active = true"), true);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.findByCode — returns null when not found",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const adapter = new InternalCatalogAdapter();
      const result = await adapter.findByCode("9999", "CIP");
      assertEquals(result, null);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.findById — null when row missing",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const adapter = new InternalCatalogAdapter();
      const result = await adapter.findById("missing");
      assertEquals(result, null);
      assertEquals(stub.captured[0].params, ["missing"]);
    } finally {
      stub.restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "InternalCatalogAdapter.search — isControlled boolean filter is wired",
  async fn() {
    const stub = stubPostgresQuery(() => ({ rows: [] }));

    try {
      const adapter = new InternalCatalogAdapter();
      await adapter.search({ isControlled: true });

      const call = stub.captured[0];
      assertEquals(call.sql.includes("is_controlled = $1"), true);
      assertEquals(call.params[0], true);
    } finally {
      stub.restore();
    }
  },
});
