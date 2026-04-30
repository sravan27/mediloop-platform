/**
 * Auth on referral letters + medical imaging routes (no DB/R2).
 * Port 8012 — separate from professional-assets (8011).
 *
 * Run from repo root:
 * deno test --config backend/deno.json --allow-net --allow-env --allow-read --allow-run tests/backend/clinicalReferralMedicalImagingAuth.test.ts
 */
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { TestServer } from "../utils/testServer.ts";

const PORT = 8012;
const testServer = new TestServer(PORT);

const t = (
  name: string,
  fn: (ctx: Deno.TestContext) => void | Promise<void>,
) => Deno.test({ name, sanitizeResources: false, sanitizeOps: false }, fn);

t("Clinical referral/imaging - setup: start test server", async () => {
  await testServer.start();
});

t("GET /api/clinical/referral-letters without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/clinical/referral-letters`,
    { headers: { "Content-Type": "application/json" } },
  );
  assertEquals(res.status, 401);
});

t("POST /api/clinical/referral-letters without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/clinical/referral-letters`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patient_id: "x", letter_type: "X" }),
    },
  );
  assertEquals(res.status, 401);
});

t("GET /api/clinical/medical-imaging without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/clinical/medical-imaging`,
    { headers: { "Content-Type": "application/json" } },
  );
  assertEquals(res.status, 401);
});

t("POST /api/clinical/medical-imaging without Bearer returns 401", async () => {
  const res = await fetch(
    `${testServer.getBaseUrl()}/api/clinical/medical-imaging`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ patient_id: "x", contentType: "image/png", dataBase64: "e30=" }),
    },
  );
  assertEquals(res.status, 401);
});

t("Clinical referral/imaging - teardown: stop test server", async () => {
  await testServer.stop();
});
