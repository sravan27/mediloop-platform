import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs/promises";

const EMAIL = process.env.E2E_LOGIN_EMAIL || "";
const PASSWORD = process.env.E2E_LOGIN_PASSWORD || "";
/** Optional: pin a specific consultation; otherwise the script picks one from GET /api/teleconsultations. */
const PREFERRED_ID = process.env.E2E_TELECONSULTATION_ID || "";
/** Backend origin (must match Vite `VITE_API_URL` / `VITE_API_BASE_URL`; default matches `src/services/clinicalApi.ts`). */
const API_BASE =
  process.env.E2E_API_BASE_URL ||
  process.env.VITE_API_URL ||
  process.env.VITE_API_BASE_URL ||
  "http://localhost:8000";

async function ensureCaptureDir() {
  const dir = path.resolve(process.cwd(), "e2e-captures");
  await fs.mkdir(dir, { recursive: true });
  return dir;
}

/**
 * Picks a teleconsultation id via GET /api/teleconsultations (Bearer + workspace headers from localStorage).
 * Prefers: today, confirmed, not in-person, end in the future.
 */
async function discoverTeleconsultationId(page: Page): Promise<string | null> {
  if (PREFERRED_ID) return PREFERRED_ID;

  return page.evaluate(
    async (apiBase: string) => {
      const token =
        localStorage.getItem("mediloop_access_token") ||
        localStorage.getItem("auth_token");
      if (!token) return null;

      let tenantId: string | null = null;
      let membershipId: string | null = null;
      try {
        const raw = localStorage.getItem("mediloop_active_context_v1");
        if (raw) {
          const ctx = JSON.parse(raw) as {
            tenantId?: string;
            membershipId?: string;
          };
          if (ctx.tenantId && ctx.membershipId) {
            tenantId = ctx.tenantId;
            membershipId = ctx.membershipId;
          }
        }
      } catch {
        /* ignore */
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      };
      if (tenantId && membershipId) {
        headers["X-Mediloop-Tenant-Id"] = tenantId;
        headers["X-Mediloop-Membership-Id"] = membershipId;
      }

      const res = await fetch(`${apiBase}/api/teleconsultations`, { headers });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        consultations?: Array<{
          id: string;
          status: string;
          start_time: string;
          end_time: string;
          reason?: string | null;
        }>;
      };
      const list = data.consultations ?? [];
      if (list.length === 0) return null;

      const now = Date.now();
      const isFuture = (c: (typeof list)[0]) =>
        new Date(c.end_time).getTime() > now;
      const isTele = (c: (typeof list)[0]) => {
        const r = (c.reason || "").toLowerCase();
        return !r.includes("in-person");
      };
      const isToday = (c: (typeof list)[0]) => {
        const d = new Date(c.start_time);
        const t = new Date();
        return d.toDateString() === t.toDateString();
      };

      const scored = list.filter((c) => isFuture(c) && isTele(c));
      const pick =
        scored.find((c) => c.status === "confirmed" && isToday(c)) ??
        scored.find((c) => c.status === "confirmed") ??
        scored.find((c) => c.status === "pending") ??
        scored[0] ??
        null;

      return pick?.id ?? null;
    },
    API_BASE,
  );
}

test("capture full workspace, mini-call, and prescription+mini", async ({ page, baseURL }) => {
  test.skip(!EMAIL || !PASSWORD, "Set E2E_LOGIN_EMAIL and E2E_LOGIN_PASSWORD.");

  const captureDir = await ensureCaptureDir();

  await page.goto(`${baseURL}/login`, { waitUntil: "domcontentloaded" });

  // Login (V2): email step, then "Continue with Email", then password + Sign in (see LoginFormV2 / PasswordFieldsV2).
  await page.getByRole("textbox", { name: "Email" }).fill(EMAIL);
  await page.getByRole("button", { name: "Continue with Email" }).click();
  const passwordField = page.getByLabel("Password", { exact: true });
  await expect(passwordField).toBeVisible({ timeout: 15_000 });
  await passwordField.fill(PASSWORD);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.endsWith("/login"), { timeout: 60_000 }),
    page.getByRole("button", { name: "Sign in" }).click(),
  ]);
  await page.waitForLoadState("networkidle");

  const workspaceId = await discoverTeleconsultationId(page);
  test.skip(
    !workspaceId,
    `No teleconsultation found via GET ${API_BASE}/api/teleconsultations (logged in? active workspace? or set E2E_TELECONSULTATION_ID).`,
  );

  test.info().annotations.push({
    type: "teleconsultation_id",
    description: workspaceId,
  });

  await page.goto(`${baseURL}/teleconsultation/workspace/${workspaceId}`, {
    waitUntil: "networkidle",
  });

  await expect(page.getByText("Teleconsultation in progress")).toBeVisible({ timeout: 30_000 });
  await page.screenshot({
    path: path.join(captureDir, "1-full-workspace.png"),
    fullPage: true,
  });

  await page.getByRole("button", { name: "Minimize" }).click();
  await page.waitForTimeout(1000);

  await page.screenshot({
    path: path.join(captureDir, "2-mini-call.png"),
    fullPage: true,
  });

  await page.goto(`${baseURL}/create-prescription`, { waitUntil: "networkidle" });
  await page.waitForTimeout(1000);

  await page.screenshot({
    path: path.join(captureDir, "3-prescription-with-mini.png"),
    fullPage: true,
  });

  const mini = page.locator('button[aria-label="Toggle microphone"]').first();
  await mini.click();
  await page.locator('button[aria-label="Toggle camera"]').first().click();
  await page.locator('button[title="Maximize"], button[aria-label="Maximize workspace"]').first().click();
  await page.waitForTimeout(1000);
  await page.locator('button[aria-label="End call"], button:has-text("End call")').first().click();

  // Video artifact is automatically produced by Playwright and stored under test-results.
});
