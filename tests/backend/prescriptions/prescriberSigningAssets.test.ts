import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { loadPrescriberSigningAssets } from "../../../backend/modules/prescriptions/document/prescriberSigningAssets.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;
const USER_ID = "33333333-3333-4333-8333-333333333333";

const originalQuery = postgresService.query.bind(postgresService);

Deno.test({
  name: "loadPrescriberSigningAssets — returns empty assets when auth.users is missing",
  ...testOpts,
  async fn() {
    postgresService.query = () => {
      const err = new Error(
        'relation "auth.users" does not exist',
      ) as Error & { fields: { code: string; message: string } };
      err.fields = {
        code: "42P01",
        message: 'relation "auth.users" does not exist',
      };
      return Promise.reject(err);
    };
    try {
      const assets = await loadPrescriberSigningAssets(USER_ID);
      assertEquals(assets.licenseNumber, null);
      assertEquals(assets.doctorLogoR2Key, null);
      assertEquals(assets.doctorSignatureR2Key, null);
      assertEquals(assets.profileUpdatedAt, null);
    } finally {
      postgresService.query = originalQuery;
    }
  },
});
