import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { rejectNationalPortalSecretsInBody } from "../../../backend/modules/integrations/national-billing/utils/nationalBillingRequestGuard.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function mockCtx() {
  const captured: { status: number; body: unknown } = { status: 0, body: null };
  return {
    ctx: {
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
    },
    captured,
  };
}

Deno.test(
  "rejectNationalPortalSecretsInBody blocks cns_password",
  testOpts,
  () => {
    const { ctx, captured } = mockCtx();
    const ok = rejectNationalPortalSecretsInBody(ctx as never, {
      nationalProviderId: "X",
      cns_password: "secret",
    });
    assertEquals(ok, false);
    assertEquals(captured.status, 400);
  },
);

Deno.test(
  "rejectNationalPortalSecretsInBody allows provider ids",
  testOpts,
  () => {
    const { ctx } = mockCtx();
    const ok = rejectNationalPortalSecretsInBody(ctx as never, {
      nationalProviderId: "LU-1",
      nationalEstablishmentId: "EST-2",
    });
    assertEquals(ok, true);
  },
);
