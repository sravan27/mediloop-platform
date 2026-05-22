import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  addDaysToIsoDate,
  isRefillDueWithinLeadWindow,
} from "../../../backend/modules/prescriptions/utils/refillReminderDates.ts";

const testOpts = { sanitizeResources: false, sanitizeOps: false } as const;

Deno.test("addDaysToIsoDate — adds calendar days", testOpts, () => {
  assertEquals(addDaysToIsoDate("2026-05-20", 5), "2026-05-25");
});

Deno.test("isRefillDueWithinLeadWindow — due within lead window", testOpts, () => {
  assertEquals(
    isRefillDueWithinLeadWindow("2026-05-26", "2026-05-21", 5),
    true,
  );
});

Deno.test("isRefillDueWithinLeadWindow — too far in future", testOpts, () => {
  assertEquals(
    isRefillDueWithinLeadWindow("2026-05-26", "2026-05-10", 5),
    false,
  );
});
