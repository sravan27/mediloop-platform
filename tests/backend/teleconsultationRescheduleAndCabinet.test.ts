/**
 * Reschedule requests (migration_038), schedule validation, cabinet planning feed.
 * Run: cd backend && deno task test-backend-no-email
 *
 * Requires: TEST_DATABASE_URL, migrations through teleconsultation_reschedule_requests.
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

let doctorEmail = "";
let doctorPassword = "";
let doctorId = "";
let doctorToken = "";
let doctorTenantId = "";
let doctorMembershipId = "";
let patientEmail = "";
let patientPassword = "";
let patientId = "";
let patientToken = "";
let phTenantId = "";
let phMembershipId = "";
let consultationId = "";
let hasRescheduleTable = false;

async function postJson(
  path: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  const requestIp = `10.41.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
      ...(headers || {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function getJson(
  path: string,
  headers?: Record<string, string>,
) {
  const requestIp = `10.41.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
      ...(headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function doctorContextJson(
  method: "POST" | "PATCH" | "PUT",
  path: string,
  body: Record<string, unknown> | undefined,
  token: string,
  tenantId: string,
  membershipId: string,
) {
  const requestIp = `10.41.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Mediloop-Tenant-Id": tenantId,
      "X-Mediloop-Membership-Id": membershipId,
      "X-Forwarded-For": requestIp,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

async function patientPatchJson(
  path: string,
  body: Record<string, unknown>,
  token: string,
) {
  const requestIp = `10.41.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

Deno.test({
  name: "Teleconsultation reschedule validation + approve + cabinet planning feed (integration)",
  sanitizeResources: false,
  sanitizeOps: false,
}, async () => {
  await testDb.connect();
  const tbl = await testDb.query<{ reg: string | null }>(
    `SELECT to_regclass('public.teleconsultation_reschedule_requests')::text AS reg`,
  );
  hasRescheduleTable = Boolean(tbl[0]?.reg);
  if (!hasRescheduleTable) {
    console.warn(
      "  ⚠️  teleconsultation_reschedule_requests missing — apply migration_038; skipping test",
    );
    await testDb.close();
    return;
  }

  await testServer.start();

  try {
    const ts = Date.now();
    doctorEmail = `cab-doc-${ts}@example.com`;
    doctorPassword = "CabDocTest!@#1";
    patientEmail = `cab-pat-${ts}@example.com`;
    patientPassword = "CabPatTest!@#1";

    const regDoc = await postJson("/api/auth/register", {
      email: doctorEmail,
      password: doctorPassword,
      fullName: "Cabinet Test Doctor",
      role: "doctor",
    });
    assertEquals(regDoc.res.status, 201, JSON.stringify(regDoc.data));

    const tokDoc = await testDb.getVerificationToken(doctorEmail);
    assertExists(tokDoc);
    const verifyDoc = await fetch(
      `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(tokDoc!)}`,
    );
    assertEquals(verifyDoc.status, 200);

    const loginDoc = await postJson("/api/auth/login", {
      email: doctorEmail,
      password: doctorPassword,
    });
    assertEquals(loginDoc.res.status, 200);
    doctorToken = String(loginDoc.data.access_token || "");
    doctorId = String(loginDoc.data.user?.id || "");
    assert(doctorToken.length > 20 && doctorId.length > 0);

    const regPat = await postJson("/api/auth/register", {
      email: patientEmail,
      password: patientPassword,
      fullName: "Cabinet Test Patient",
      role: "patient",
    });
    assertEquals(regPat.res.status, 201);
    const tokPat = await testDb.getVerificationToken(patientEmail);
    assertExists(tokPat);
    const verifyPat = await fetch(
      `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(tokPat!)}`,
    );
    assertEquals(verifyPat.status, 200);

    const loginPat = await postJson("/api/auth/login", {
      email: patientEmail,
      password: patientPassword,
    });
    assertEquals(loginPat.res.status, 200);
    patientToken = String(loginPat.data.access_token || "");
    patientId = String(loginPat.data.user?.id || "");
    assert(patientToken.length > 20 && patientId.length > 0);

    const primary = await testDb.query<{ tenant_id: string; id: string }>(
      `SELECT tenant_id, id FROM public.user_tenants
       WHERE user_id = $1::uuid AND is_primary = true LIMIT 1`,
      [doctorId],
    );
    assertExists(primary[0]);
    doctorTenantId = primary[0].tenant_id;
    doctorMembershipId = primary[0].id;

    const phTenant = await testDb.query<{ id: string }>(
      `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
       VALUES ($1, $2, $3, 'personal_health', true) RETURNING id`,
      [`PH cab ${ts}`, `ph_cab_${ts}`, `ph-cab-${ts}.test`],
    );
    phTenantId = phTenant[0].id;
    const phMem = await testDb.query<{ id: string }>(
      `INSERT INTO public.user_tenants
        (user_id, tenant_id, role, is_primary, is_active, status)
       VALUES ($1::uuid, $2::uuid, 'patient', false, true, 'active')
       RETURNING id`,
      [patientId, phTenantId],
    );
    phMembershipId = phMem[0].id;
    await testDb.execute(
      `INSERT INTO public.personal_health_tenants (user_id, tenant_id)
       VALUES ($1::uuid, $2::uuid)
       ON CONFLICT (user_id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, updated_at = NOW()`,
      [patientId, phTenantId],
    );

    const createConn = await doctorContextJson(
      "POST",
      "/api/clinical/doctor-patient-connections",
      { patient_id: patientId },
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    assertEquals(createConn.res.status, 201, JSON.stringify(createConn.data));
    const conn = (createConn.data as { connection?: { id?: string } }).connection;
    assertExists(conn?.id);
    const connId = String(conn!.id);

    const accept = await patientPatchJson(
      `/api/clinical/doctor-patient-connections/${connId}`,
      { status: "accepted" },
      patientToken,
    );
    assertEquals(accept.res.status, 200, JSON.stringify(accept.data));

    await testDb.execute(
      `DELETE FROM public.doctor_availability WHERE doctor_id = $1::uuid`,
      [doctorId],
    );
    await testDb.execute(
      `INSERT INTO public.doctor_availability
        (doctor_id, day_of_week, start_time, end_time, is_available, appointment_type)
       VALUES ($1::uuid, 0, '08:00', '18:00', true, 'teleconsultation')`,
      [doctorId],
    );

    const start = new Date("2035-06-10T10:00:00.000Z");
    const end = new Date("2035-06-10T10:30:00.000Z");
    const book = await postJson(
      "/api/clinical/patient/consultation-bookings",
      {
        doctor_id: doctorId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        title: "Cabinet / reschedule test",
        reason: "[appointment:teleconsultation] Test visit",
        duration_minutes: 30,
        appointment_type: "teleconsultation",
      },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(book.res.status, 201, JSON.stringify(book.data));
    const c = (book.data as { consultation?: { id?: string } }).consultation;
    assertExists(c?.id);
    consultationId = String(c!.id);

    const patch = await doctorContextJson(
      "PATCH",
      `/api/teleconsultations/${consultationId}`,
      { status: "confirmed" },
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    assertEquals(patch.res.status, 200, JSON.stringify(patch.data));

    const fromFeed = new Date("2035-06-01T00:00:00.000Z").toISOString();
    const toFeed = new Date("2035-06-30T23:59:59.000Z").toISOString();
    const feed = await getJson(
      `/api/clinical/cabinet-planning/feed?from=${encodeURIComponent(fromFeed)}&to=${encodeURIComponent(toFeed)}`,
      {
        Authorization: `Bearer ${doctorToken}`,
        "X-Mediloop-Tenant-Id": doctorTenantId,
        "X-Mediloop-Membership-Id": doctorMembershipId,
      },
    );
    assertEquals(feed.res.status, 200, JSON.stringify(feed.data));
    const events = (feed.data as { events?: { id: string }[] }).events ?? [];
    const hit = events.find((e) => e.id === consultationId);
    assertExists(hit, "cabinet feed should include the confirmed consultation");

    const patientFeed = await getJson(
      `/api/clinical/cabinet-planning/feed?from=${encodeURIComponent(fromFeed)}&to=${encodeURIComponent(toFeed)}`,
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(patientFeed.res.status, 403, "cabinet feed is doctor-only");

    const badDayStart = new Date("2035-06-11T10:00:00.000Z");
    const badDayEnd = new Date("2035-06-11T10:30:00.000Z");
    const badRes = await postJson(
      `/api/teleconsultations/${consultationId}/reschedule-requests`,
      {
        requested_start_time: badDayStart.toISOString(),
        requested_end_time: badDayEnd.toISOString(),
      },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(badRes.res.status, 400, JSON.stringify(badRes.data));
    assertEquals(
      (badRes.data as { error?: string }).error,
      "OUTSIDE_AVAILABILITY",
    );

    const okStart = new Date("2035-06-10T11:00:00.000Z");
    const okEnd = new Date("2035-06-10T11:30:00.000Z");
    const okRes = await postJson(
      `/api/teleconsultations/${consultationId}/reschedule-requests`,
      {
        requested_start_time: okStart.toISOString(),
        requested_end_time: okEnd.toISOString(),
      },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(okRes.res.status, 201, JSON.stringify(okRes.data));
    const reqId = String(
      (okRes.data as { reschedule_request?: { id?: string } }).reschedule_request
        ?.id ?? "",
    );
    assert(reqId.length > 10);

    const approve = await doctorContextJson(
      "POST",
      `/api/teleconsultations/${consultationId}/reschedule-requests/${reqId}/approve`,
      {},
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    assertEquals(approve.res.status, 200, JSON.stringify(approve.data));
    const updated = (approve.data as { consultation?: { start_time?: string } })
      .consultation;
    assertExists(updated?.start_time);
    assertEquals(
      new Date(updated!.start_time!).toISOString(),
      okStart.toISOString(),
    );
  } finally {
    if (doctorId && patientId) {
      try {
        await testDb.execute(
          `DELETE FROM public.teleconsultation_reschedule_requests
           WHERE teleconsultation_id IN (
             SELECT id FROM public.teleconsultations
             WHERE doctor_id = $1::uuid OR patient_id = $2::uuid
           )`,
          [doctorId, patientId],
        );
      } catch {
        /* ignore */
      }
      await testDb.execute(
        `DELETE FROM public.doctor_availability WHERE doctor_id = $1::uuid`,
        [doctorId],
      );
      await testDb.execute(
        `DELETE FROM public.teleconsultations WHERE doctor_id = $1::uuid OR patient_id = $2::uuid`,
        [doctorId, patientId],
      );
      await testDb.execute(
        `DELETE FROM public.doctor_patient_connections WHERE doctor_id = $1::uuid OR patient_id = $2::uuid`,
        [doctorId, patientId],
      );
    }
    if (phTenantId && patientId) {
      await testDb.execute(
        `DELETE FROM public.personal_health_tenants WHERE user_id = $1::uuid`,
        [patientId],
      );
      await testDb.execute(
        `DELETE FROM public.user_tenants WHERE tenant_id = $1::uuid`,
        [phTenantId],
      );
      await testDb.execute(`DELETE FROM public.tenants WHERE id = $1::uuid`, [
        phTenantId,
      ]);
    }
    if (doctorEmail) await testDb.deleteTestUser(doctorEmail);
    if (patientEmail) {
      try {
        await testDb.deleteTestUser(patientEmail);
      } catch {
        /* ignore */
      }
    }
    await testServer.stop();
    await testDb.close();
  }
});
