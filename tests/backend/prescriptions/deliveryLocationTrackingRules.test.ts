import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { maskCourierDisplayName } from "../../../backend/modules/prescriptions/services/deliveryLocationTrackingRules.ts";

Deno.test("maskCourierDisplayName returns first name only", () => {
  assertEquals(maskCourierDisplayName("Jean Dupont"), "Jean");
  assertEquals(maskCourierDisplayName(null), null);
});
