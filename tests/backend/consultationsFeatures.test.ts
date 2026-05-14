/**
 * Consultations: JWT join windows, patient booking → doctor notification,
 * doctor confirm → patient notification, video-session start/end, API payloads.
 *
 * Prerequisites: TEST_DATABASE_URL, migrations through teleconsultations + notifications
 * (including migration_037 for video_session_* columns — video-session tests skip if absent).
 *
 * Run (from repo root): cd backend && deno task test-backend-no-email
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";
import {
  assertIssueWindow,
  buildPermissions,
  jwtExpiresAt,
  jwtNotBefore,
} from "../../backend/modules/clinical/services/teleconsultationJitsiUtils.ts";
import type { TeleconsultJitsiRole } from "../../backend/modules/clinical/services/teleconsultationJitsiTypes.ts";

const PORT = 8010;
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
let hasVideoSessionColumns = false;
let bookedConsultationId = "";

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

async function postJson(
  path: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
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
  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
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
  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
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
  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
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

async function postEmpty(
  path: string,
  token: string,
  extra?: Record<string, string>,
) {
  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const res = await fetch(`${testServer.getBaseUrl()}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "X-Forwarded-For": requestIp,
      ...(extra || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  return { res, data };
}

t("Consultations features - JWT patient join window (60s before start)", () => {
  const start = new Date("2035-06-01T14:00:00.000Z");
  const end = new Date("2035-06-01T14:30:00.000Z");
  const nbf = jwtNotBefore(start, "patient" as TeleconsultJitsiRole);
  assertEquals(
    nbf.toISOString(),
    new Date(start.getTime() - 60_000).toISOString(),
  );
  const exp = jwtExpiresAt(end, "patient" as TeleconsultJitsiRole);
  assertEquals(
    exp.toISOString(),
    new Date(end.getTime() + 2 * 60_000).toISOString(),
  );
});

t("Consultations features - JWT doctor prep window (10m before, 15m after end)", () => {
  const start = new Date("2035-06-01T14:00:00.000Z");
  const end = new Date("2035-06-01T14:30:00.000Z");
  const nbf = jwtNotBefore(start, "doctor" as TeleconsultJitsiRole);
  assertEquals(
    nbf.toISOString(),
    new Date(start.getTime() - 10 * 60_000).toISOString(),
  );
  const exp = jwtExpiresAt(end, "doctor" as TeleconsultJitsiRole);
  assertEquals(
    exp.toISOString(),
    new Date(end.getTime() + 15 * 60_000).toISOString(),
  );
});

t("Consultations features - Jitsi workspace permissions are role-scoped", () => {
  const doctor = buildPermissions("doctor" as TeleconsultJitsiRole);
  assertEquals(doctor.canUseChat, true);
  assertEquals(doctor.canViewPatientContext, true);
  assertEquals(doctor.canWriteClinicalNotes, true);
  assertEquals(doctor.canUseDoctorActions, true);

  const patient = buildPermissions("patient" as TeleconsultJitsiRole);
  assertEquals(patient.canUseChat, true);
  assertEquals(patient.canViewPatientContext, false);
  assertEquals(patient.canWriteClinicalNotes, false);
  assertEquals(patient.canUseDoctorActions, false);
});

t("Consultations features - assertIssueWindow patient inside slot", () => {
  const start = new Date("2035-06-01T14:00:00.000Z");
  const end = new Date("2035-06-01T14:30:00.000Z");
  const mid = new Date("2035-06-01T14:15:00.000Z");
  assertIssueWindow(start, end, "patient" as TeleconsultJitsiRole, mid);
});

t("Consultations features - assertIssueWindow patient too early throws", () => {
  const start = new Date("2035-06-01T14:00:00.000Z");
  const end = new Date("2035-06-01T14:30:00.000Z");
  const tooEarly = new Date("2035-06-01T13:58:00.000Z");
  let threw = false;
  try {
    assertIssueWindow(start, end, "patient" as TeleconsultJitsiRole, tooEarly);
  } catch (e) {
    threw = e instanceof Error && e.message === "JOIN_TOO_EARLY";
  }
  assert(threw, "expected JOIN_TOO_EARLY for patient before start-60s");
});

t("Consultations features - assertIssueWindow patient after window throws", () => {
  const start = new Date("2035-06-01T14:00:00.000Z");
  const end = new Date("2035-06-01T14:30:00.000Z");
  const late = new Date("2035-06-01T14:35:00.000Z");
  let threw = false;
  try {
    assertIssueWindow(start, end, "patient" as TeleconsultJitsiRole, late);
  } catch (e) {
    threw = e instanceof Error && e.message === "JOIN_WINDOW_EXPIRED";
  }
  assert(threw, "expected JOIN_WINDOW_EXPIRED after patient JWT tail");
});

t("Consultations features - setup DB + server + migration probe", async () => {
  await testDb.connect();
  const colRows = await testDb.query<{ col: string }>(
    `SELECT column_name AS col FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'teleconsultations'
       AND column_name IN ('video_session_started_at', 'video_session_ended_at')`,
  );
  hasVideoSessionColumns = colRows.length >= 2;
  if (!hasVideoSessionColumns) {
    console.warn(
      "  ⚠️  migration_037 not applied — video-session HTTP tests will be skipped",
    );
  }
  await testServer.start();
});

t("Consultations features - register doctor + patient, verify, login", async () => {
  const ts = Date.now();
  doctorEmail = `consult-doc-${ts}@example.com`;
  doctorPassword = "ConsultFeatDoc!@#1";
  patientEmail = `consult-pat-${ts}@example.com`;
  patientPassword = "ConsultFeatPat!@#1";

  const regDoc = await postJson("/api/auth/register", {
    email: doctorEmail,
    password: doctorPassword,
    fullName: "Consultations Test Doctor",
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
    fullName: "Consultations Test Patient",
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
    [`PH consult ${ts}`, `ph_consult_${ts}`, `ph-consult-${ts}.test`],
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
});

t("Consultations features - connection accepted (patient)", async () => {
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
});

t("Consultations features - patient booking accepts current time cell", async () => {
  const start = new Date(Date.now() - 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const book = await postJson(
    "/api/clinical/patient/consultation-bookings",
    {
      doctor_id: doctorId,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      title: "Current cell booking",
      reason: "Booking should be allowed while the selected cell is active.",
      duration_minutes: 30,
      appointment_type: "teleconsultation",
    },
    { Authorization: `Bearer ${patientToken}` },
  );
  assertEquals(book.res.status, 201, JSON.stringify(book.data));
  const c = (book.data as { consultation?: { id?: string } }).consultation;
  assertExists(c?.id);

  await testDb.execute(
    `DELETE FROM public.teleconsultations WHERE id = $1::uuid`,
    [String(c!.id)],
  );
});

t("Consultations features - patient booking creates pending + doctor notification", async () => {
  const start = new Date(Date.now() + 45 * 60_000);
  const end = new Date(start.getTime() + 30 * 60_000);
  const book = await postJson(
    "/api/clinical/patient/consultation-bookings",
    {
      doctor_id: doctorId,
      start_time: start.toISOString(),
      end_time: end.toISOString(),
      title: "Follow-up discussion",
      reason: "Need advice on medication adjustment plan.",
      duration_minutes: 30,
      appointment_type: "teleconsultation",
    },
    { Authorization: `Bearer ${patientToken}` },
  );
  assertEquals(book.res.status, 201, JSON.stringify(book.data));
  const c = (book.data as { consultation?: { id?: string } }).consultation;
  assertExists(c?.id);
  bookedConsultationId = String(c!.id);

  const hist = await getJson(
    "/api/notifications/history?inbox=professional_personal&limit=20",
    { Authorization: `Bearer ${doctorToken}` },
  );
  assertEquals(hist.res.status, 200, JSON.stringify(hist.data));
  const rows = (hist.data as { notifications?: Record<string, unknown>[] })
    .notifications ?? [];
  const pending = rows.find(
    (n) =>
      String(n.event_type) === "consultation_request_pending" &&
      String((n.data as Record<string, unknown>)?.teleconsultation_id) ===
        bookedConsultationId,
  );
  assertExists(
    pending,
    "expected consultation_request_pending for doctor in professional_personal inbox",
  );
});

t(
  "Consultations features - patient cannot book again with same doctor while another is active",
  async () => {
    const start = new Date(Date.now() + 90 * 60_000);
    const end = new Date(start.getTime() + 30 * 60_000);
    const second = await postJson(
      "/api/clinical/patient/consultation-bookings",
      {
        doctor_id: doctorId,
        start_time: start.toISOString(),
        end_time: end.toISOString(),
        title: "Second booking attempt",
        reason:
          "Should be rejected because the patient already has a pending or confirmed visit with this doctor.",
        duration_minutes: 30,
        appointment_type: "teleconsultation",
      },
      { Authorization: `Bearer ${patientToken}` },
    );
    assertEquals(second.res.status, 409, JSON.stringify(second.data));
    const msg = String((second.data as { error?: string }).error ?? "");
    assert(msg.includes("this doctor"), msg);
  },
);

t("Consultations features - doctor confirm notifies patient (personal_health inbox)", async () => {
  const patch = await doctorContextJson(
    "PATCH",
    `/api/teleconsultations/${bookedConsultationId}`,
    { status: "confirmed" },
    doctorToken,
    doctorTenantId,
    doctorMembershipId,
  );
  assertEquals(patch.res.status, 200, JSON.stringify(patch.data));
  const updated = (patch.data as { consultation?: { status?: string } })
    .consultation;
  assertEquals(updated?.status, "confirmed");

  const hist = await getJson(
    "/api/notifications/history?inbox=personal_health&limit=20",
    {
      Authorization: `Bearer ${patientToken}`,
      "X-Mediloop-Tenant-Id": phTenantId,
      "X-Mediloop-Membership-Id": phMembershipId,
    },
  );
  assertEquals(hist.res.status, 200, JSON.stringify(hist.data));
  const rows = (hist.data as { notifications?: Record<string, unknown>[] })
    .notifications ?? [];
  const booked = rows.find(
    (n) =>
      String(n.event_type) === "consultation_booked_by_doctor" &&
      String((n.data as Record<string, unknown>)?.teleconsultation_id) ===
        bookedConsultationId,
  );
  assertExists(
    booked,
    "expected consultation_booked_by_doctor in patient personal_health inbox",
  );
});

t("Consultations features - GET teleconsultation includes optional video_session fields", async () => {
  const one = await getJson(
    `/api/teleconsultations/${bookedConsultationId}`,
    {
      Authorization: `Bearer ${patientToken}`,
    },
  );
  assertEquals(one.res.status, 200);
  const tc = (one.data as { consultation?: Record<string, unknown> }).consultation;
  assertExists(tc);
  assertEquals(tc!.id, bookedConsultationId);
  if (hasVideoSessionColumns) {
    assert(
      "video_session_started_at" in tc! && "video_session_ended_at" in tc!,
      "expected video session keys on consultation payload",
    );
  }
});

t("Consultations features - video-session start/end (skipped without migration_037)", async () => {
  if (!hasVideoSessionColumns) {
    console.log("  (skip) video-session API requires migration_037");
    return;
  }
  const start = await postEmpty(
    `/api/teleconsultations/${bookedConsultationId}/video-session/start`,
    patientToken,
  );
  assertEquals(start.res.status, 200, JSON.stringify(start.data));
  const afterStart =
    (start.data as { consultation?: { video_session_started_at?: string | null } })
      .consultation;
  assertExists(afterStart?.video_session_started_at);

  const end = await postEmpty(
    `/api/teleconsultations/${bookedConsultationId}/video-session/end`,
    patientToken,
  );
  assertEquals(end.res.status, 200, JSON.stringify(end.data));
  const afterEnd =
    (end.data as { consultation?: { video_session_ended_at?: string | null } })
      .consultation;
  assertExists(afterEnd?.video_session_ended_at);
});

t("Consultations features - teardown", async () => {
  if (doctorId && patientId) {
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
});
