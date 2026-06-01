import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import { allowsThirdPartyOcr } from "../../../backend/modules/prescriptions/ocr/prescriptionOcrPatientPreference.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function stubQuery(
  impl: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>,
) {
  const original = postgresService.query.bind(postgresService);
  (postgresService as unknown as { query: typeof original }).query = (
    sql: string,
    params?: unknown[],
  ) => impl(sql, params);
  return () => {
    (postgresService as unknown as { query: typeof original }).query = original;
  };
}

Deno.test({
  ...testOpts,
  name: "allowsThirdPartyOcr returns true by default when user missing",
  async fn() {
    const restore = stubQuery(async () => ({ rows: [] }));
    try {
      const allowed = await allowsThirdPartyOcr(
        "11111111-1111-1111-8111-111111111111",
      );
      assertEquals(allowed, true);
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "allowsThirdPartyOcr reads false preference",
  async fn() {
    const restore = stubQuery(async () => ({
      rows: [{ allow_third_party_ocr: false }],
    }));
    try {
      const allowed = await allowsThirdPartyOcr(
        "11111111-1111-1111-8111-111111111111",
      );
      assertEquals(allowed, false);
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "allowsThirdPartyOcr falls back to true when migration missing",
  async fn() {
    const restore = stubQuery(async () => {
      throw {
        fields: {
          code: "42703",
          message: 'column "allow_third_party_ocr" does not exist',
        },
      };
    });
    try {
      const allowed = await allowsThirdPartyOcr(
        "11111111-1111-1111-8111-111111111111",
      );
      assertEquals(allowed, true);
    } finally {
      restore();
    }
  },
});
