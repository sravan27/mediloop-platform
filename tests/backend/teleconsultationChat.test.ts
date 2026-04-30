/**
 * Teleconsultation Mediloop-hosted chat (migration_039).
 * Run: cd backend && deno task test-backend-no-email
 *
 * Requires: TEST_DATABASE_URL, migration_039 applied (teleconsultation_chat_messages).
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8015;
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
let consultationId = "";
let hasChatTable = false;
let otherPatientEmail = "";

async function postJson(
  path: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  const requestIp = `10.42.${runSeed}.${(requestCounter++ % 200) + 1}`;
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
  const requestIp = `10.42.${runSeed}.${(requestCounter++ % 200) + 1}`;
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
  method: "POST" | "GET" | "PATCH",
  path: string,
  body: Record<string, unknown> | undefined,
  token: string,
  tenantId: string,
  membershipId: string,
) {
  const requestIp = `10.42.${runSeed}.${(requestCounter++ % 200) + 1}`;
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

Deno.test({
  name: "Teleconsultation chat — list/post, access control (integration)",
  sanitizeResources: false,
  sanitizeOps: false,
}, async () => {
  await testDb.connect();
  const tbl = await testDb.query<{ reg: string | null }>(
    `SELECT to_regclass('public.teleconsultation_chat_messages')::text AS reg`,
  );
  hasChatTable = Boolean(tbl[0]?.reg);
  if (!hasChatTable) {
    console.warn(
      "  ⚠️  teleconsultation_chat_messages missing — apply migration_039; skipping test",
    );
    await testDb.close();
    return;
  }

  await testServer.start();

  try {
    const ts = Date.now();
    doctorEmail = `tc-chat-doc-${ts}@example.com`;
    doctorPassword = "TcChatDoc!@#1";
    patientEmail = `tc-chat-pat-${ts}@example.com`;
    patientPassword = "TcChatPat!@#1";

    const regDoc = await postJson("/api/auth/register", {
      email: doctorEmail,
      password: doctorPassword,
      fullName: "TC Chat Doctor",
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
      fullName: "TC Chat Patient",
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
      [`PH tcchat ${ts}`, `ph_tcchat_${ts}`, `ph-tcchat-${ts}.test`],
    );
    phTenantId = phTenant[0].id;
    await testDb.execute(
      `INSERT INTO public.user_tenants
        (user_id, tenant_id, role, is_primary, is_active, status)
       VALUES ($1::uuid, $2::uuid, 'patient', false, true, 'active')`,
      [patientId, phTenantId],
    );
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

    const accept = await fetch(`${testServer.getBaseUrl()}/api/clinical/doctor-patient-connections/${connId}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${patientToken}`,
        "X-Forwarded-For": `10.42.${runSeed}.99`,
      },
      body: JSON.stringify({ status: "accepted" }),
    });
    assertEquals(accept.status, 200);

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

    const start = new Date("2036-03-02T10:00:00.000Z");
    const end = new Date("2036-03-02T10:30:00.000Z");
    const book = await postJson(
      "/api/clinical/patient/consultation-bookings",
      {
        doctor_id: doctorId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        title: "Chat API test",
        reason: "[appointment:teleconsultation] Chat test",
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

    const empty = await getJson(
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(empty.res.status, 200, JSON.stringify(empty.data));
    assertEquals((empty.data as { messages?: unknown[] }).messages?.length, 0);

    const pSend = await postJson(
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { body: "  Hello from patient  " },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(pSend.res.status, 201, JSON.stringify(pSend.data));
    const pMsg = (pSend.data as { message?: { body?: string; sender_role?: string } }).message;
    assertEquals(pMsg?.body, "Hello from patient");
    assertEquals(pMsg?.sender_role, "patient");

    const dSend = await doctorContextJson(
      "POST",
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { body: "Doctor reply" },
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    assertEquals(dSend.res.status, 201, JSON.stringify(dSend.data));

    const listed = await doctorContextJson(
      "GET",
      `/api/teleconsultations/${consultationId}/chat/messages`,
      undefined,
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    assertEquals(listed.res.status, 200, JSON.stringify(listed.data));
    const msgs = (listed.data as { messages?: { sender_role: string; body: string }[] }).messages ??
      [];
    assertEquals(msgs.length, 2);
    assertEquals(msgs[0].sender_role, "patient");
    assertEquals(msgs[1].sender_role, "doctor");

    otherPatientEmail = `tc-chat-other-${ts}@example.com`;
    const regOther = await postJson("/api/auth/register", {
      email: otherPatientEmail,
      password: "OtherTcChat!1",
      fullName: "Other Patient",
      role: "patient",
    });
    assertEquals(regOther.res.status, 201);
    const tokO = await testDb.getVerificationToken(otherPatientEmail);
    assertExists(tokO);
    await fetch(
      `${testServer.getBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(tokO!)}`,
    );
    const loginO = await postJson("/api/auth/login", {
      email: otherPatientEmail,
      password: "OtherTcChat!1",
    });
    assertEquals(loginO.res.status, 200);
    const otherToken = String(loginO.data.access_token || "");

    const forbiddenGet = await getJson(
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { Authorization: `Bearer ${otherToken}` },
    );
    assertEquals(forbiddenGet.res.status, 404, JSON.stringify(forbiddenGet.data));

    const badBody = await postJson(
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { body: "   " },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(badBody.res.status, 400, JSON.stringify(badBody.data));

    await doctorContextJson(
      "PATCH",
      `/api/teleconsultations/${consultationId}`,
      { status: "cancelled" },
      doctorToken,
      doctorTenantId,
      doctorMembershipId,
    );
    const afterCancel = await postJson(
      `/api/teleconsultations/${consultationId}/chat/messages`,
      { body: "Should fail" },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(afterCancel.res.status, 403, JSON.stringify(afterCancel.data));
  } finally {
    if (doctorId && patientId) {
      try {
        await testDb.execute(
          `DELETE FROM public.teleconsultation_chat_messages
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
    if (otherPatientEmail) {
      try {
        await testDb.deleteTestUser(otherPatientEmail);
      } catch {
        /* ignore */
      }
    }
    await testServer.stop();
    await testDb.close();
  }
});
