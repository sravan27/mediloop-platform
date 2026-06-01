import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { postgresService } from "../../../backend/shared/services/postgresService.ts";
import {
  enrichPrescriptionsWithPartyDisplay,
  isMissingAuthUsersProfessionalTitleColumn,
  lookupUserProfileHints,
} from "../../../backend/modules/prescriptions/services/prescriptionPartyDisplay.ts";
import type { Prescription } from "../../../backend/modules/prescriptions/types/index.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

const USER_ID = "11111111-1111-1111-8111-111111111111";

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
  name: "isMissingAuthUsersProfessionalTitleColumn detects undefined column",
  fn() {
    assertEquals(
      isMissingAuthUsersProfessionalTitleColumn({
        fields: {
          code: "42703",
          message: 'column "professional_title" does not exist',
        },
      }),
      true,
    );
    assertEquals(
      isMissingAuthUsersProfessionalTitleColumn({
        fields: { code: "42703", message: "column foo does not exist" },
      }),
      false,
    );
  },
});

Deno.test({
  ...testOpts,
  name: "lookupUserProfileHints returns full_name and professional_title",
  async fn() {
    const restore = stubQuery(async (sql) => {
      assertEquals(sql.includes("professional_title"), true);
      return {
        rows: [{
          id: USER_ID,
          full_name: "Dr Jane Doe",
          professional_title: "dr",
        }],
      };
    });
    try {
      const hints = await lookupUserProfileHints([USER_ID]);
      assertEquals(hints.get(USER_ID), {
        fullName: "Dr Jane Doe",
        professionalTitle: "dr",
      });
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "lookupUserProfileHints falls back to names-only when professional_title column missing",
  async fn() {
    let call = 0;
    const restore = stubQuery(async (sql) => {
      call += 1;
      if (call === 1) {
        throw {
          fields: {
            code: "42703",
            message: 'column "professional_title" does not exist',
          },
        };
      }
      assertEquals(sql.includes("professional_title"), false);
      return {
        rows: [{ id: USER_ID, full_name: "Dr Jane Doe" }],
      };
    });
    try {
      const hints = await lookupUserProfileHints([USER_ID]);
      assertEquals(hints.get(USER_ID), {
        fullName: "Dr Jane Doe",
        professionalTitle: null,
      });
      assertEquals(call, 2);
    } finally {
      restore();
    }
  },
});

Deno.test({
  ...testOpts,
  name: "enrichPrescriptionsWithPartyDisplay attaches display fields",
  async fn() {
    const restore = stubQuery(async () => ({
      rows: [{
        id: USER_ID,
        full_name: "Patient One",
        professional_title: null,
      }],
    }));
    try {
      const rx = {
        id: "22222222-2222-1111-8111-222222222222",
        patientId: USER_ID,
        prescriberUserId: USER_ID,
      } as Prescription;
      const [enriched] = await enrichPrescriptionsWithPartyDisplay([rx]);
      assertEquals(enriched.patientDisplayName, "Patient One");
      assertEquals(enriched.prescriberDisplayName, "Patient One");
      assertEquals(enriched.prescriberProfessionalTitle, null);
    } finally {
      restore();
    }
  },
});
