/**
 * Password Hash Guard — Integration Test
 *
 * Verifies that passwords are ALWAYS stored as bcrypt hashes in auth.users,
 * never as plaintext. Covers:
 *   1. Registration: new user's password_hash is bcrypt.
 *   2. Password change: updated password_hash is still bcrypt (not the raw string).
 *   3. DB constraint: a direct plaintext UPDATE is rejected by the CHECK constraint
 *      added in migration_048.
 *
 * Reuses TestServer + TestDb from the existing test infrastructure.
 * Port 8016 — distinct from other backend test suites.
 */

import {
  assert,
  assertEquals,
  assertExists,
  assertRejects,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestDb } from "../utils/testDb.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8016;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const testServer = new TestServer(PORT);
const testDb = new TestDb();

const BCRYPT_REGEX = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;

const runSeed = Date.now() % 200;
let requestCounter = 1;

const TEST_EMAIL = `pwd-guard-${Date.now()}@example.com`;
const TEST_PASSWORD = "Original$ecure123!";
const NEW_PASSWORD = "Changed$ecure456!";

const t = (name: string, fn: () => void | Promise<void>) =>
  Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

async function jsonPost(
  endpoint: string,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
) {
  const requestIp = `10.40.${runSeed}.${(requestCounter++ % 200) + 1}`;
  const hdrs: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Forwarded-For": requestIp,
    ...headers,
  };
  const response = await fetch(`${BASE_URL}${endpoint}`, {
    method: "POST",
    headers: hdrs,
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = await response.json();
  } catch { /* empty body */ }
  return { status: response.status, data };
}

async function getStoredHash(email: string): Promise<string> {
  const rows = await testDb.query<{ password_hash: string }>(
    `SELECT password_hash FROM auth.users WHERE email = $1`,
    [email],
  );
  assertExists(rows[0], `User ${email} should exist in auth.users`);
  return rows[0].password_hash;
}

// ============================================================================
// Setup
// ============================================================================

t("password-hash-guard setup: start server + db", async () => {
  await testDb.connect();
  await testServer.start();
});

// ============================================================================
// 1. Registration stores a bcrypt hash, NOT the plaintext password
// ============================================================================

t("registration stores password as bcrypt hash", async () => {
  const { status, data } = await jsonPost("/api/auth/register", {
    email: TEST_EMAIL,
    password: TEST_PASSWORD,
    fullName: "Password Guard Test",
    role: "patient",
  });

  assert(
    [200, 201].includes(status),
    `Registration should succeed, got ${status}: ${JSON.stringify(data)}`,
  );

  const hash = await getStoredHash(TEST_EMAIL);

  assert(
    BCRYPT_REGEX.test(hash),
    `password_hash should match bcrypt pattern, got: ${hash.substring(0, 20)}...`,
  );
  assert(
    hash !== TEST_PASSWORD,
    "password_hash must NOT equal the plaintext password",
  );
});

// ============================================================================
// 2. Password change also stores a new bcrypt hash
// ============================================================================

t("change-password stores new password as bcrypt hash", async () => {
  // Verify email so we can log in
  await testDb.execute(
    `UPDATE auth.users SET email_verified = true WHERE email = $1`,
    [TEST_EMAIL],
  );

  // Log in to get a JWT
  const { status: loginStatus, data: loginData } = await jsonPost(
    "/api/auth/login",
    { email: TEST_EMAIL, password: TEST_PASSWORD },
  );
  assertEquals(loginStatus, 200, `Login should succeed, got ${loginStatus}`);
  const token = loginData.access_token as string;
  assertExists(token, "Login should return access_token");

  const hashBefore = await getStoredHash(TEST_EMAIL);

  // Change password
  const { status: changeStatus, data: changeData } = await jsonPost(
    "/api/auth/change-password",
    { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
    { Authorization: `Bearer ${token}` },
  );
  assertEquals(
    changeStatus,
    200,
    `Password change should succeed, got ${changeStatus}: ${JSON.stringify(changeData)}`,
  );

  // Verify the stored hash is bcrypt, different from both plaintexts, and
  // different from the previous hash (proving it was actually changed).
  const hash = await getStoredHash(TEST_EMAIL);
  assert(
    BCRYPT_REGEX.test(hash),
    `After change, password_hash should be bcrypt, got: ${hash.substring(0, 20)}...`,
  );
  assert(hash !== NEW_PASSWORD, "password_hash must NOT equal new plaintext");
  assert(hash !== TEST_PASSWORD, "password_hash must NOT equal old plaintext");
  assert(hash !== hashBefore, "password_hash should differ from the old hash");
});

// ============================================================================
// 3. DB CHECK constraint rejects plaintext stored directly
// ============================================================================

t("DB constraint rejects direct plaintext password_hash update", async () => {
  try {
    await testDb.execute(
      `UPDATE auth.users SET password_hash = $1 WHERE email = $2`,
      ["this-is-plaintext-not-bcrypt", TEST_EMAIL],
    );
    assert(false, "UPDATE with plaintext should have been rejected by CHECK constraint");
  } catch (e: unknown) {
    const msg = String(e);
    assert(
      msg.includes("auth_users_password_hash_bcrypt_chk") || msg.includes("violates check constraint"),
      `Expected constraint violation, got: ${msg}`,
    );
  }
});

// ============================================================================
// Cleanup
// ============================================================================

t("password-hash-guard cleanup", async () => {
  await testDb.execute(`DELETE FROM auth.users WHERE email = $1`, [TEST_EMAIL]);
  await testServer.stop();
  await testDb.close();
});
