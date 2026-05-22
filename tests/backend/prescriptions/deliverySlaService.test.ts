import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  computePromisedBy,
  computeSlaStatus,
  defaultServiceLevelFromMetadata,
} from "../../../backend/modules/prescriptions/services/deliverySlaService.ts";

Deno.test("computePromisedBy express_4h adds four hours", () => {
  const anchor = "2026-05-19T10:00:00.000Z";
  const promised = computePromisedBy("express_4h", anchor);
  assertEquals(promised, "2026-05-19T14:00:00.000Z");
});

Deno.test("defaultServiceLevelFromMetadata falls back to standard_24h", () => {
  assertEquals(defaultServiceLevelFromMetadata({}), "standard_24h");
  assertEquals(
    defaultServiceLevelFromMetadata({ serviceLevel: "same_day" }),
    "same_day",
  );
});

Deno.test("computeSlaStatus breached when past promisedBy", () => {
  const promised = new Date(Date.now() - 60_000).toISOString();
  assertEquals(
    computeSlaStatus({
      promisedBy: promised,
      deliveryStatus: "assigned",
      deliveredAt: null,
    }),
    "breached",
  );
});
