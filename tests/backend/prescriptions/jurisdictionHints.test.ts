import { assertEquals } from "jsr:@std/assert";
import {
  inferCountryCodeFromText,
  jurisdictionFromCountryCode,
} from "../../../backend/modules/prescriptions/services/jurisdictionHints.ts";

Deno.test("inferCountryCodeFromText detects Luxembourg and France", () => {
  assertEquals(
    inferCountryCodeFromText("12 rue de la Gare, L-1610 Luxembourg"),
    "LU",
  );
  assertEquals(
    inferCountryCodeFromText("10 avenue de Paris, 75001 Paris, France"),
    "FR",
  );
});

Deno.test("jurisdictionFromCountryCode maps FR and LU", () => {
  assertEquals(jurisdictionFromCountryCode("FR"), "FR");
  assertEquals(jurisdictionFromCountryCode("LU"), "LU");
});
