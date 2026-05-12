/**
 * Slice 9b-2 — Confirm invitation acceptance writes a user_tenants row.
 *
 * The Workplaces UX assumes that when a user accepts an invitation to a
 * clinic / pharmacy / cabinet, a `public.user_tenants` membership row is
 * created so the workspace switcher (built on `GET /api/me/workplaces`)
 * picks it up automatically. `invitationService.acceptInvitation` is
 * meant to do that, but until now we had no test that pinned that
 * behavior down — so we add one here.
 *
 * Strategy:
 *   1. Spin up the live test stack (TestServer + TestDb).
 *   2. Register user A (the future invitee) and verify their email so
 *      they exist in `auth.users`.
 *   3. Seed a clinic tenant + a pending invitation row directly in the
 *      DB (bypassing /api/invitations/send so we don't depend on email
 *      delivery).
 *   4. Hit `POST /api/invitations/accept` with the invitation token +
 *      the user's existing credentials.
 *   5. Assert the new `public.user_tenants` row has the right
 *      (user_id, tenant_id, role, is_active, status='active') and the
 *      invitation row flips to status='accepted'.
 */

import {
  assert,
  assertEquals,
  assertExists,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8012;
const testServer = new TestServer(PORT);
const testDb = new TestDb();
const runSeed = Date.now() % 200;
let requestCounter = 1;

let testEmail = "";
let testPassword = "";
let userId = "";
let clinicTenantId = "";
let invitationId = "";
let invitationToken = "";

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

t("9b-2 setup - server + register/verify invitee", async () => {
  await testDb.connect();
  await testServer.start();

  const ts = Date.now();
  testEmail = `invite-target-${ts}@example.com`;
  testPassword = "InviteTarget123!@#";

  const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const reg = await fetch(`${testServer.getBaseUrl()}/api/auth/register`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Forwarded-For": requestIp,
    },
    body: JSON.stringify({
      email: testEmail,
      password: testPassword,
      fullName: "Slice 9b Invitee",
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
});

t("9b-2 setup - seed clinic tenant + pending invitation", async () => {
  const ts = Date.now();

  const clinic = await testDb.query<{ id: string }>(
    `INSERT INTO public.tenants (name, schema, domain, tenant_type, is_active)
     VALUES ($1, $2, $3, 'clinic', true)
     RETURNING id::text AS id`,
    [
      `Clinic Invite Slice9b ${ts}`,
      `tenant_invite_slice9b_${ts}`,
      `invite-slice9b-${ts}`,
    ],
  );
  clinicTenantId = clinic[0].id;

  // Use a brand-new auth user to play the role of the inviter so we
  // don't need an admin auth token. The invitation table only requires
  // a valid invited_by_user_id; permission checks live in the
  // /send route which we are intentionally bypassing here.
  const inviterEmail = `inviter-${ts}@example.com`;
  const inviterRows = await testDb.query<{ id: string }>(
    `INSERT INTO auth.users (email, password_hash, full_name, role, is_active, email_verified)
     VALUES ($1, 'placeholder-hash', 'Inviter Slice9b', 'doctor', true, true)
     RETURNING id::text AS id`,
    [inviterEmail],
  );
  const inviterId = inviterRows[0].id;

  invitationToken = `slice9b-token-${ts}-${crypto.randomUUID()}`;
  const inv = await testDb.query<{ id: string }>(
    `INSERT INTO public.invitations
       (email, invited_by_user_id, tenant_id, role, token, status, expires_at)
     VALUES ($1, $2::uuid, $3::uuid, 'doctor', $4, 'pending', NOW() + INTERVAL '24 hours')
     RETURNING id::text AS id`,
    [testEmail, inviterId, clinicTenantId, invitationToken],
  );
  invitationId = inv[0].id;
});

t(
  "POST /api/invitations/accept - creates user_tenants row for existing user",
  async () => {
    const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
    const res = await fetch(
      `${testServer.getBaseUrl()}/api/invitations/accept`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Forwarded-For": requestIp,
        },
        body: JSON.stringify({
          token: invitationToken,
          password: testPassword,
          fullName: "Slice 9b Invitee",
        }),
      },
    );
    const data = await res.json().catch(() => ({}));
    assertEquals(res.status, 200, `accept failed: ${JSON.stringify(data)}`);
    assertEquals(data.success, true);

    // user_tenants row must exist
    const memberships = await testDb.query<{
      role: string;
      is_active: boolean;
      is_primary: boolean;
      status: string;
    }>(
      `SELECT role, is_active, is_primary, status
       FROM public.user_tenants
       WHERE user_id = $1::uuid AND tenant_id = $2::uuid`,
      [userId, clinicTenantId],
    );
    assertEquals(memberships.length, 1);
    assertEquals(memberships[0].role, "doctor");
    assertEquals(memberships[0].is_active, true);
    assertEquals(memberships[0].is_primary, false);
    assertEquals(String(memberships[0].status).toLowerCase(), "active");

    // invitation must be flipped to accepted
    const inv = await testDb.query<{ status: string }>(
      `SELECT status FROM public.invitations WHERE id = $1::uuid`,
      [invitationId],
    );
    assertEquals(inv.length, 1);
    assertEquals(String(inv[0].status).toLowerCase(), "accepted");
  },
);

t(
  "POST /api/invitations/accept - new membership shows up in /api/me/workplaces",
  async () => {
    // Log the invitee in to get an access token, then verify the
    // newly-created membership is visible to the workplace cluster API.
    const requestIp = `10.31.${runSeed}.${(requestCounter++ % 200) + 1}`;
    const login = await fetch(`${testServer.getBaseUrl()}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Forwarded-For": requestIp,
      },
      body: JSON.stringify({ email: testEmail, password: testPassword }),
    });
    assertEquals(login.status, 200);
    const loginData = await login.json();
    const accessToken = String(loginData.access_token || "");
    assert(accessToken.length > 20);

    const res = await fetch(`${testServer.getBaseUrl()}/api/me/workplaces`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Forwarded-For": requestIp,
      },
    });
    assertEquals(res.status, 200);
    const data = await res.json();
    const tenantIds = (data.workplaces as Array<{ tenant_id: string }>).map(
      (w) => w.tenant_id,
    );
    assert(
      tenantIds.includes(clinicTenantId),
      `Expected clinic ${clinicTenantId} in workplaces, got ${JSON.stringify(tenantIds)}`,
    );
  },
);

t("9b-2 teardown", async () => {
  if (clinicTenantId) {
    await testDb.execute(
      `DELETE FROM public.invitations WHERE tenant_id = $1::uuid`,
      [clinicTenantId],
    );
    await testDb.execute(
      `DELETE FROM public.user_tenants WHERE tenant_id = $1::uuid`,
      [clinicTenantId],
    );
    await testDb.execute(`DELETE FROM public.tenants WHERE id = $1::uuid`, [
      clinicTenantId,
    ]);
  }
  if (testEmail) {
    await testDb.deleteTestUser(testEmail);
  }
  // Cleanup the placeholder inviter user (no easy email handle without re-querying).
  await testDb.execute(
    `DELETE FROM auth.users WHERE email LIKE 'inviter-%@example.com' AND password_hash = 'placeholder-hash'`,
  );
  await testServer.stop();
  await testDb.close();
});
