import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  canExposePositioningDebug,
  isSupplierPositioningApply,
  isSupplierPositioningShadowMode,
} from "../../../backend/modules/positioning/config/positioningFlags.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

function withEnv(
  vars: Record<string, string | undefined>,
  fn: () => void,
): void {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = Deno.env.get(k);
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  try {
    fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test("supplier shadow flag defaults false", testOpts, () => {
  withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: undefined,
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: undefined,
    },
    () => {
      assertEquals(isSupplierPositioningShadowMode(), false);
      assertEquals(isSupplierPositioningApply(), false);
    },
  );
});

Deno.test("debug metadata blocked for pharmacist without dev env", testOpts, () => {
  withEnv(
    {
      MEDILOOP_SUPPLIER_POSITIONING_SHADOW_MODE: "true",
      MEDILOOP_SUPPLIER_POSITIONING_APPLY: "false",
      DENO_ENV: "production",
      NODE_ENV: "production",
    },
    () => {
      assertEquals(
        canExposePositioningDebug({
          debugQueryParam: true,
          userRole: "pharmacist",
        }),
        false,
      );
      assertEquals(
        canExposePositioningDebug({
          debugQueryParam: true,
          userRole: "superadmin",
        }),
        true,
      );
    },
  );
});
