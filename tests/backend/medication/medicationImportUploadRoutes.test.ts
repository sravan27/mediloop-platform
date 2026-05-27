/**
 * Superadmin BDPM zip upload route tests.
 */

import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import type { Context } from "https://deno.land/x/oak@v12.6.1/mod.ts";
import { uploadBdpmImportHandler } from "../../../backend/modules/medication/routes/medicationImportBatches.ts";
import type { MedicationImportDashboardService } from "../../../backend/modules/medication/services/medicationImportDashboardService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
function fabricate(user?: { id: string; role: string } | null) {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: {
      user: user === null ? undefined : user ?? { id: "sa-1", role: "superadmin" },
    },
    request: {
      headers: new Headers({ "content-type": "application/json" }),
      body: () => ({ type: "form-data" }),
    },
    response: {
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
  return { ctx: ctx as unknown as Context, captured };
}

Deno.test({
  name: "bdpm upload — non-multipart 400",
  ...testOpts,
}, async () => {
  const { ctx, captured } = fabricate();
  await uploadBdpmImportHandler({} as MedicationImportDashboardService)(ctx);
  assertEquals(captured.status, 400);
});

Deno.test({
  name: "bdpm upload — pharmacist 403",
  ...testOpts,
}, async () => {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  const ctx = {
    state: { user: { id: "ph-1", role: "pharmacist" } },
    request: {
      headers: new Headers({ "content-type": "multipart/form-data" }),
    },
    response: {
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
  await uploadBdpmImportHandler({} as MedicationImportDashboardService)(
    ctx as unknown as Context,
  );
  assertEquals(captured.status, 403);
});
