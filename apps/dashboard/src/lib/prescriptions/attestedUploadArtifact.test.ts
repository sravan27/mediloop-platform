/* @vitest-environment node */
import { describe, expect, it } from "vitest";

import {
  attestedUploadContentSourceDisclaimer,
  attestedUploadContentSourceLabel,
  attestedUploadSigningLevelLabel,
} from "./attestedUploadArtifact";

describe("attestedUploadArtifact helpers", () => {
  it("labels content sources", () => {
    expect(attestedUploadContentSourceLabel("linked_e_prescription")).toContain(
      "e-prescription",
    );
  });

  it("warns when medications are not from linked e-Rx", () => {
    expect(attestedUploadContentSourceDisclaimer("ocr_hints_only")).toMatch(
      /does not include medication/i,
    );
  });

  it("labels signing levels", () => {
    expect(attestedUploadSigningLevelLabel("qualified_production")).toMatch(
      /Qualified/i,
    );
  });
});
