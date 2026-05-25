import { describe, expect, it } from "vitest";
import {
  DEFAULT_PRESCRIPTION_COUNTRY_CODE,
  normalizePrescriptionCountryCode,
  PRESCRIPTION_COUNTRY_CODES,
} from "./prescriptionCountryCodes";

describe("prescriptionCountryCodes", () => {
  it("only allows FR and LU", () => {
    expect(PRESCRIPTION_COUNTRY_CODES).toEqual(["FR", "LU"]);
    expect(DEFAULT_PRESCRIPTION_COUNTRY_CODE).toBe("LU");
  });

  it("rejects unsupported country codes", () => {
    expect(normalizePrescriptionCountryCode("BE")).toBeNull();
    expect(normalizePrescriptionCountryCode("de")).toBeNull();
  });

  it("normalizes supported codes", () => {
    expect(normalizePrescriptionCountryCode(" fr ")).toBe("FR");
    expect(normalizePrescriptionCountryCode("lu")).toBe("LU");
  });
});
