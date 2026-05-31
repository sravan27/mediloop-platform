import { describe, expect, it } from "vitest";
import {
  formatPharmacyPatientReference,
  pharmacyOrderKind,
  pharmacyPreparationNextAction,
  stockMatchSourceLabel,
} from "./pharmacyQueueDisplay";

describe("pharmacyQueueDisplay", () => {
  it("classifies refill vs first prescription", () => {
    expect(pharmacyOrderKind({ refillRequestId: "r-1" })).toBe("refill");
    expect(pharmacyOrderKind({ refillRequestId: null })).toBe(
      "first_prescription",
    );
  });

  it("formats patient reference without exposing full uuid", () => {
    const ref = formatPharmacyPatientReference(
      "22222222-2222-4222-8222-222222222222",
    );
    expect(ref).toMatch(/^Patient ····/);
    expect(ref).not.toContain("22222222-2222-4222-8222-222222222222");
  });

  it("prefers patient display name when provided", () => {
    expect(
      formatPharmacyPatientReference(
        "22222222-2222-4222-8222-222222222222",
        "Jane Patient",
      ),
    ).toBe("Jane Patient");
  });

  it("labels stock match sources", () => {
    expect(stockMatchSourceLabel("medication_catalog")).toBe(
      "Medication catalog",
    );
    expect(stockMatchSourceLabel("manual_stock")).toBe("Manual stock item");
    expect(stockMatchSourceLabel("unavailable")).toBe("Unavailable");
  });

  it("suggests payment when basket exists", () => {
    const action = pharmacyPreparationNextAction({
      inboxStatus: "preparing",
      overallStatus: "ready_to_assemble",
      hasOrder: true,
      orderLocked: false,
    });
    expect(action.label).toBe("Request payment");
  });
});
