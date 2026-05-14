/* @vitest-environment jsdom */
/**
 * Frontend PR 2 — privacy guarantee for the package timeline page.
 *
 * The package + delivery view MUST NOT surface any medical /
 * prescription / address data. We feed `PackageBody` a payload whose
 * `package.metadata` and `delivery.metadata` are spiked with tagged
 * secrets that *would* be a violation if rendered, then scan the
 * resulting DOM for any of them. The page passes when:
 *
 *   - none of the canary strings appear in the rendered DOM
 *   - the whitelisted operational fields ARE rendered (so the test
 *     fails loudly if a future refactor accidentally drops them and
 *     the page silently degrades into a blank card)
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { PackageBody } from "./PackageTimelinePage";
import type { ApiPharmacyPackageView } from "@/services/ordersApi";

const MEDICATION_CANARY = "Amoxicillin500-CANARY";
const DIAGNOSIS_CANARY = "asthma-DIAGNOSIS-CANARY";
const ADDRESS_CANARY = "123 Patient Street, Paris-CANARY";
const PRESCRIPTION_ID_CANARY = "rx-CANARY-id";
const PATIENT_NAME_CANARY = "Patient FullName CANARY";

function spikedView(): ApiPharmacyPackageView {
  return {
    package: {
      id: "pkg-1",
      orderId: "ord-1",
      pharmacyTenantId: "ph-1",
      packageReference: "PKG-ABC-001",
      status: "sealed",
      packedByUserId: null,
      sealedAt: "2026-05-13T11:00:00Z",
      tamperEvidentSealCode: "SEAL-XYZ",
      temperatureRequirement: "cold",
      // Tagged secrets we should NEVER render — every field below
      // simulates upstream data that occasionally leaks into
      // metadata when callers are sloppy.
      metadata: {
        medication_name: MEDICATION_CANARY,
        diagnosis: DIAGNOSIS_CANARY,
        patient_address: ADDRESS_CANARY,
        prescription_id: PRESCRIPTION_ID_CANARY,
        patient_full_name: PATIENT_NAME_CANARY,
      },
      createdAt: "2026-05-13T10:00:00Z",
      updatedAt: "2026-05-13T11:00:00Z",
    },
    delivery: {
      id: "del-1",
      orderId: "ord-1",
      packageId: "pkg-1",
      deliveryProviderId: "carrier-1",
      status: "in_transit",
      deliveryVerificationTokenHash: "hash-x",
      tokenExpiresAt: "2026-06-13T10:00:00Z",
      deliveryQrFileId: null,
      recipientType: "patient",
      recipientName: "Recipient At Door", // operational, allowed
      recipientVerifiedAt: null,
      pickedUpAt: "2026-05-13T12:00:00Z",
      deliveredAt: null,
      failedAt: null,
      failureReason: null,
      metadata: {
        medication_name: MEDICATION_CANARY,
        diagnosis: DIAGNOSIS_CANARY,
        patient_address: ADDRESS_CANARY,
        prescription_id: PRESCRIPTION_ID_CANARY,
        patient_full_name: PATIENT_NAME_CANARY,
      },
      createdAt: "2026-05-13T11:30:00Z",
      updatedAt: "2026-05-13T12:00:00Z",
    },
  };
}

describe("PackageBody — privacy contract", () => {
  it("never renders medication / diagnosis / address / prescription / patient-name strings from metadata", () => {
    const { container } = render(<PackageBody data={spikedView()} />);
    const html = container.innerHTML;
    for (const canary of [
      MEDICATION_CANARY,
      DIAGNOSIS_CANARY,
      ADDRESS_CANARY,
      PRESCRIPTION_ID_CANARY,
      PATIENT_NAME_CANARY,
    ]) {
      expect(
        html.includes(canary),
        `leaked sensitive metadata: ${canary}`,
      ).toBe(false);
    }
  });

  it("renders the whitelisted operational fields (sanity)", () => {
    const { container } = render(<PackageBody data={spikedView()} />);
    const html = container.innerHTML;
    expect(html).toContain("PKG-ABC-001"); // package reference
    expect(html).toContain("SEAL-XYZ"); // tamper-evident seal
    expect(html).toContain("Recipient At Door"); // recipient name at door
    expect(html).toContain("carrier-1"); // carrier id
  });
});
