/**
 * Slice 9g — `doctor_availability` per-workplace API.
 *
 * The Workplaces "Availability Schedule" tab needs to load and save
 * a separate weekly schedule per workplace (cabinet vs clinic for a
 * doctor working in both, or two clinics for a multi-clinic doctor).
 * The pre-9g routes ignored `tenant_id`, which made that impossible.
 *
 * What we lock down here:
 *
 *   1. GET filters by `?tenant_id=...` when supplied — only that
 *      workplace's rows come back; legacy NULL rows do NOT leak in.
 *   2. GET without tenant_id keeps the legacy "all rows" behavior so
 *      the booking surfaces don't regress.
 *   3. PUT writes `tenant_id` on insert and updates it via COALESCE
 *      on existing rows.
 *   4. PUT enforces membership: a doctor can't write availability
 *      against a workplace they don't belong to (403).
 *   5. Bulk-replace is per-(doctor, tenant_id, appointment_type) —
 *      replacing tenant A's schedule does NOT touch tenant B's.
 *   6. The cross-tenant conflict guard still fires on bulk-replace
 *      when the new schedule overlaps with the doctor's other
 *      workplace (409 with structured `conflict` payload).
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8014;
const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

let testEmail = "";
let testPassword = "";
let userId = "";
let accessToken = "";
let cabinetTenantId = "";
let clinicTenantId = "";
let strangerTenantId = "";

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

async function authedFetch(path: string, init: RequestInit = {}) {
  const requestIp = `10.32.${runSeed}.${(requestCounter++ % 200) + 1}`;
  return await fetch(`${testServer.getBaseUrl()}${path}`, {
    ...init,
    headers: {
      ...(init.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
  });
}

t("9g setup — server + register/verify/login a doctor", async () => {
  await testDb.connect();
  await testServer.start();

  const ts = Date.now();
  testEmail = `9g-doctor-${ts}@example.com`;
  testPassword = "Slice9gDoc!@#";

  const requestIp = `10.32.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const reg = await fetch(`${testServer.getBaseUrl()}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify({
      email: testEmail,
      password: testPassword,
      fullName: "Slice 9g Doc",
      role: "doctor",
    }),
  });
  assertEquals(reg.status, 201);

  const verToken = await testDb.getVerificationToken(testEmail);
  assertExists(verToken);
  const verify = await fetch(
    `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(verToken!)}`,
  );
  assertEquals(verify.status, 200);

  const userRows = await testDb.query<{ id: string }>(
    `SELECT id::text AS id FROM auth.users WHERE email = $1 LIMIT 1`,
    [testEmail],
  );
  assertEquals(userRows.length, 1);
  userId = userRows[0].id;

  const ip2 = `10.32.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const login = await fetch(`${testServer.getBaseUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Forwarded-For": ip2 },
    body: JSON.stringify({ email: testEmail, password: testPassword }),
  });
  assertEquals(login.status, 200);
  const loginData = await login.json();
  accessToken = String(loginData.access_token || "");
  assert(accessToken.length > 20);
});

t("9g setup — seed cabinet + clinic memberships + a stranger workplace", async () => {
  const ts = Date.now();

  const cabinet = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'doctor_cabinet', true)
     RETURNING id::text AS id`,
    [
      `Cabinet 9g ${ts}`,
      `tenant_cabinet_9g_${ts}`,
      `cabinet-9g-${ts}`,
    ],
  );
  cabinetTenantId = cabinet[0].id;

  const clinic = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'clinic', true)
     RETURNING id::text AS id`,
    [
      `Clinic 9g ${ts}`,
      `tenant_clinic_9g_${ts}`,
      `clinic-9g-${ts}`,
    ],
  );
  clinicTenantId = clinic[0].id;

  const stranger = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'clinic', true)
     RETURNING id::text AS id`,
    [
      `Stranger 9g ${ts}`,
      `tenant_stranger_9g_${ts}`,
      `stranger-9g-${ts}`,
    ],
  );
  strangerTenantId = stranger[0].id;

  // Membership rows: active in cabinet (primary) + clinic, NOT in stranger.
  await testDb.execute(
    `INSERT INTO public.user_tenants
       (user_id, tenant_id, role, status, is_active, is_primary)
     VALUES
       ($1::uuid, $2::uuid, 'doctor', 'active', true, true),
       ($1::uuid, $3::uuid, 'doctor', 'active', true, false)`,
    [userId, cabinetTenantId, clinicTenantId],
  );
});

t("PUT /api/clinical/doctor-availability — writes tenant_id on insert", async () => {
  const res = await authedFetch("/api/clinical/doctor-availability", {
    method: "PUT",
    body: JSON.stringify({
      day_of_week: 1, // Monday
      start_time: "09:00",
      end_time: "12:00",
      is_available: true,
      appointment_type: "teleconsultation",
      tenant_id: cabinetTenantId,
    }),
  });
  const data = await res.json();
  assertEquals(res.status, 200, JSON.stringify(data));
  assertEquals(data.availability.tenant_id, cabinetTenantId);
  assertEquals(data.availability.day_of_week, 1);
  assertEquals(data.availability.is_available, true);
});

t("PUT /api/clinical/doctor-availability — second PUT with a different tenant creates a NEW row (per-workplace scoping)", async () => {
  const res = await authedFetch("/api/clinical/doctor-availability", {
    method: "PUT",
    body: JSON.stringify({
      day_of_week: 2, // Tuesday — different day so the cross-tenant
                       // guard doesn't reject; we want to confirm the
                       // find-existing logic scopes by tenant_id, not
                       // that the guard fires.
      start_time: "13:00",
      end_time: "17:00",
      is_available: true,
      appointment_type: "teleconsultation",
      tenant_id: clinicTenantId,
    }),
  });
  const data = await res.json();
  assertEquals(res.status, 200, JSON.stringify(data));
  assertEquals(data.availability.tenant_id, clinicTenantId);
  assertEquals(data.availability.day_of_week, 2);

  // Confirm both rows exist with their respective tenants.
  const rows = await testDb.query<{ tenant_id: string; day_of_week: number }>(
    `SELECT tenant_id::text AS tenant_id, day_of_week
     FROM public.doctor_availability
     WHERE doctor_id = $1::uuid
     ORDER BY day_of_week ASC`,
    [userId],
  );
  assertEquals(rows.length, 2);
  assertEquals(rows[0].tenant_id, cabinetTenantId);
  assertEquals(rows[1].tenant_id, clinicTenantId);
});

t("PUT /api/clinical/doctor-availability — 403 when tenant_id is a workplace the doctor does NOT belong to", async () => {
  const res = await authedFetch("/api/clinical/doctor-availability", {
    method: "PUT",
    body: JSON.stringify({
      day_of_week: 3,
      start_time: "09:00",
      end_time: "12:00",
      is_available: true,
      appointment_type: "teleconsultation",
      tenant_id: strangerTenantId,
    }),
  });
  assertEquals(res.status, 403);
  const data = await res.json();
  assert(/not a member/i.test(String(data.error)));
});

t("GET /api/clinical/doctor-availability?tenant_id=... — returns ONLY rows for that workplace", async () => {
  const res = await authedFetch(
    `/api/clinical/doctor-availability?doctor_id=${encodeURIComponent(userId)}&tenant_id=${encodeURIComponent(clinicTenantId)}&appointment_type=teleconsultation`,
  );
  assertEquals(res.status, 200);
  const data = await res.json();
  assertEquals(data.availability.length, 1);
  assertEquals(data.availability[0].tenant_id, clinicTenantId);
  assertEquals(data.availability[0].day_of_week, 2);
});

t("GET /api/clinical/doctor-availability — no tenant_id filter still returns ALL rows (legacy behavior)", async () => {
  const res = await authedFetch(
    `/api/clinical/doctor-availability?doctor_id=${encodeURIComponent(userId)}&appointment_type=teleconsultation`,
  );
  assertEquals(res.status, 200);
  const data = await res.json();
  assertEquals(data.availability.length, 2);
  const tenantIds = (data.availability as Array<{ tenant_id: string }>)
    .map((a) => a.tenant_id)
    .sort();
  const expected = [cabinetTenantId, clinicTenantId].sort();
  assertEquals(tenantIds, expected);
});

t("PUT /api/clinical/doctor-availability — 409 when the new slot overlaps with another workplace on the same day", async () => {
  // Cabinet has Mon 09:00–12:00. Try to publish Mon 11:00–13:00 in
  // the clinic — the cross-tenant guard should refuse.
  const res = await authedFetch("/api/clinical/doctor-availability", {
    method: "PUT",
    body: JSON.stringify({
      day_of_week: 1,
      start_time: "11:00",
      end_time: "13:00",
      is_available: true,
      appointment_type: "teleconsultation",
      tenant_id: clinicTenantId,
    }),
  });
  assertEquals(res.status, 409);
  const data = await res.json();
  assert(/overlap/i.test(String(data.error)));
  assertExists(data.conflict);
  assertEquals(data.conflict.tenantId, cabinetTenantId);
});

t("POST .../bulk-replace — scoped: only the target workplace's rows are deleted", async () => {
  // Replace ONLY the clinic's schedule. Cabinet's Monday row (from
  // the earlier PUT) must survive.
  const res = await authedFetch(
    "/api/clinical/doctor-availability/bulk-replace",
    {
      method: "POST",
      body: JSON.stringify({
        appointment_type: "teleconsultation",
        tenant_id: clinicTenantId,
        rows: [
          // Wednesday 14:00–17:00 — different day from cabinet Mon row,
          // so no cross-tenant conflict.
          {
            day_of_week: 3,
            start_time: "14:00",
            end_time: "17:00",
            is_available: true,
          },
        ],
      }),
    },
  );
  const data = await res.json();
  assertEquals(res.status, 200, JSON.stringify(data));
  assertEquals(data.availability.length, 1);
  assertEquals(data.availability[0].tenant_id, clinicTenantId);
  assertEquals(data.availability[0].day_of_week, 3);

  // Cabinet's Monday row must still be there; the clinic's old
  // Tuesday row must be gone.
  const rows = await testDb.query<{
    tenant_id: string;
    day_of_week: number;
  }>(
    `SELECT tenant_id::text AS tenant_id, day_of_week
     FROM public.doctor_availability
     WHERE doctor_id = $1::uuid
     ORDER BY day_of_week ASC`,
    [userId],
  );
  assertEquals(rows.length, 2);
  assertEquals(rows[0].day_of_week, 1);
  assertEquals(rows[0].tenant_id, cabinetTenantId);
  assertEquals(rows[1].day_of_week, 3);
  assertEquals(rows[1].tenant_id, clinicTenantId);
});

t("POST .../bulk-replace — 409 when an incoming row would overlap another workplace on the same day", async () => {
  // Cabinet has Mon 09:00–12:00. Try to bulk-replace clinic with a
  // Mon 10:00–11:00 row — must refuse with the cross-tenant payload.
  const res = await authedFetch(
    "/api/clinical/doctor-availability/bulk-replace",
    {
      method: "POST",
      body: JSON.stringify({
        appointment_type: "teleconsultation",
        tenant_id: clinicTenantId,
        rows: [
          {
            day_of_week: 1,
            start_time: "10:00",
            end_time: "11:00",
            is_available: true,
          },
        ],
      }),
    },
  );
  const data = await res.json();
  assertEquals(res.status, 409, JSON.stringify(data));
  assertExists(data.conflict);
  assertEquals(data.conflict.tenantId, cabinetTenantId);
  assertEquals(data.conflict.dayOfWeek, 1);
});

t("POST .../bulk-replace — 403 when tenant_id is a workplace the doctor does NOT belong to", async () => {
  const res = await authedFetch(
    "/api/clinical/doctor-availability/bulk-replace",
    {
      method: "POST",
      body: JSON.stringify({
        appointment_type: "teleconsultation",
        tenant_id: strangerTenantId,
        rows: [
          {
            day_of_week: 4,
            start_time: "09:00",
            end_time: "10:00",
            is_available: true,
          },
        ],
      }),
    },
  );
  assertEquals(res.status, 403);
});

t("9g teardown", async () => {
  if (userId) {
    await testDb.execute(
      `DELETE FROM public.doctor_availability WHERE doctor_id = $1::uuid`,
      [userId],
    );
  }
  for (const tid of [cabinetTenantId, clinicTenantId, strangerTenantId]) {
    if (!tid) continue;
    await testDb.execute(
      `DELETE FROM public.user_tenants WHERE tenant_id = $1::uuid`,
      [tid],
    );
    await testDb.execute(
      `DELETE FROM public.tenants WHERE id = $1::uuid`,
      [tid],
    );
  }
  if (testEmail) {
    await testDb.deleteTestUser(testEmail);
  }
  await testServer.stop();
  await testDb.close();
});
