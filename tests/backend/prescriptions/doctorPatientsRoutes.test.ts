/**
 * GET /api/doctor/patients?search= — prescriber patient lookup route tests.
 */

import { assertEquals, assertMatch } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { listDoctorPatientsHandler } from "../../../backend/modules/professional/routes/doctorPatients.ts";
import { DOCTOR_PATIENT_SEARCH_MAX_RESULTS } from "../../../backend/modules/prescriptions/services/prescriberPatientAccess.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const DOCTOR_ID = "33333333-3333-4333-8333-333333333333";
const TENANT_ID = "44444444-4444-4444-8444-444444444444";
const MEMBERSHIP_ID = "55555555-5555-4555-8555-555555555555";
const PATIENT_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_TENANT = "77777777-7777-4777-8777-777777777777";

interface CapturedQuery {
  sql: string;
  params: unknown[];
}
function stubPostgresQuery(
  responder: (
    sql: string,
    params: unknown[],
  ) => { rows: Record<string, unknown>[] },
): { captured: CapturedQuery[]; restore: () => void } {
  const captured: CapturedQuery[] = [];
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as {
    query: (
      sql: string,
      params?: unknown[],
    ) => Promise<{ rows: Record<string, unknown>[] }>;
  }).query = (sql, params) => {
    captured.push({ sql, params: params ?? [] });
    return Promise.resolve(responder(sql, params ?? []));
  };
  return {
    captured,
    restore: () => {
      (postgresService as unknown as { query: typeof original }).query =
        original;
    },
  };
}

function fabricate(opts: {
  role?: string;
  user?: { id: string; role?: string } | null;
  tenantId?: string | null;
  search?: string;
}) {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const url = new URL("http://test.local/api/doctor/patients");
  if (opts.search !== undefined) {
    url.searchParams.set("search", opts.search);
  }

  const ctx = {
    state: {
      user: opts.user === null
        ? undefined
        : opts.user ?? { id: DOCTOR_ID, role: opts.role ?? "doctor" },
      activeContext: opts.tenantId === null
        ? undefined
        : {
          tenantId: opts.tenantId ?? TENANT_ID,
          membershipId: MEMBERSHIP_ID,
          tenantRole: "member",
          source: "header",
        },
    },
    request: {
      method: "GET",
      url,
      headers: new Headers(),
    },
    response: {
      headers: new Headers(),
      get status() {
        return captured.status;
      },
      set status(v: number) {
        captured.status = v;
      },
      get body() {
        return captured.body;
      },
      set body(v: unknown) {
        captured.body = v;
      },
    },
  };
  return { ctx, captured };
}

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — 401 without user",
  async fn() {
    const { ctx, captured } = fabricate({ user: null });
    await listDoctorPatientsHandler(ctx as never);
    assertEquals(captured.status, 401);
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — 403 for patient role",
  async fn() {
    const { ctx, captured } = fabricate({ role: "patient" });
    await listDoctorPatientsHandler(ctx as never);
    assertEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — 403 without workspace context",
  async fn() {
    const { ctx, captured } = fabricate({ tenantId: null });
    await listDoctorPatientsHandler(ctx as never);
    assertEquals(captured.status, 403);
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — 400 when search is too short",
  async fn() {
    const { ctx, captured } = fabricate({ search: "a" });
    await listDoctorPatientsHandler(ctx as never);
    assertEquals(captured.status, 400);
    const body = captured.body as { code?: string };
    assertEquals(body.code, "search_too_short");
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — returns minimal safe fields for authorized search",
  async fn() {
    const { captured: queries, restore } = stubPostgresQuery((sql, params) => {
      if (sql.includes("doctor_patient_connections")) {
        assertEquals(params[0], DOCTOR_ID);
        assertEquals(params[1], TENANT_ID);
        assertMatch(sql, /attribution_status = 'attributed'/);
        assertMatch(sql, /status = 'accepted'/);
        return {
          rows: [{
            id: PATIENT_ID,
            full_name: "Jane Doe",
            date_of_birth: "1990-05-15",
            cns_number: "1234567890123",
            email: "jane@example.com",
          }],
        };
      }
      return { rows: [] };
    });
    try {
      const { ctx, captured } = fabricate({ search: "jane" });
      await listDoctorPatientsHandler(ctx as never);
      assertEquals(captured.status, 200);
      const body = captured.body as {
        patients?: Array<Record<string, unknown>>;
      };
      assertEquals(body.patients?.length, 1);
      const row = body.patients![0]!;
      assertEquals(row.id, PATIENT_ID);
      assertEquals(row.fullName, "Jane Doe");
      assertEquals(row.dateOfBirth, "1990-05-15");
      assertEquals(row.ageYears, 36);
      assertEquals(row.patientReference, "1234567890123");
      assertEquals(row.email, "jane@example.com");
      assertEquals(Object.keys(row).sort(), [
        "ageYears",
        "dateOfBirth",
        "email",
        "fullName",
        "id",
        "patientReference",
      ]);
      assertEquals(queries.length, 1);
      assertEquals(queries[0]!.params[2], "%jane%");
      assertEquals(queries[0]!.params[3], DOCTOR_PATIENT_SEARCH_MAX_RESULTS);
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — empty search returns default authorized panel page",
  async fn() {
    const { captured: queries, restore } = stubPostgresQuery((sql, params) => {
      if (sql.includes("doctor_patient_connections")) {
        assertEquals(params[0], DOCTOR_ID);
        assertEquals(params[1], TENANT_ID);
        assertMatch(sql, /last_interaction_at DESC/);
        assertEquals(sql.includes("LIKE"), false);
        return {
          rows: [{
            id: PATIENT_ID,
            full_name: "Jane Doe",
            date_of_birth: null,
            cns_number: null,
            email: null,
          }],
        };
      }
      return { rows: [] };
    });
    try {
      const { ctx, captured } = fabricate({});
      await listDoctorPatientsHandler(ctx as never);
      assertEquals(captured.status, 200);
      const body = captured.body as { patients?: unknown[] };
      assertEquals(body.patients?.length, 1);
      assertEquals(queries.length, 1);
      assertEquals(queries[0]!.params[2], DOCTOR_PATIENT_SEARCH_MAX_RESULTS);
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "listDoctorPatients — scopes query to prescriber + tenant (no cross-tenant)",
  async fn() {
    const { captured: queries, restore } = stubPostgresQuery(() => ({
      rows: [],
    }));
    try {
      const { ctx, captured } = fabricate({ search: "smith" });
      await listDoctorPatientsHandler(ctx as never);
      assertEquals(captured.status, 200);
      assertEquals(queries.length, 1);
      assertEquals(queries[0]!.params[0], DOCTOR_ID);
      assertEquals(queries[0]!.params[1], TENANT_ID);
      assertEquals(queries[0]!.params[1], TENANT_ID);
      assertEquals(queries[0]!.params[1] !== OTHER_TENANT, true);
    } finally {
      restore();
    }
  },
});
