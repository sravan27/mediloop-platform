/* @vitest-environment jsdom */
/**
 * Frontend PR 3 — verifies the audited "components present" sentence
 * appears verbatim in three modes:
 *
 *   1. refill-only (the most common Phase B path) → "Score based on
 *      refill behaviour only…" copy
 *   2. unscored snapshots → the matching unscoredReason copy
 *   3. an unfamiliar mix → fallback list of component labels
 *
 * Negative assertion: the rendered DOM never carries a banned term.
 */
import React from "react";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { ComponentsPresentNote } from "./ComponentsPresentNote";
import {
  ADHERENCE_UNSCORED_REASON_COPY,
  BANNED_TERMS,
  REFILL_ONLY_NOTE,
} from "@/lib/adherence/adherenceCopy";

describe("ComponentsPresentNote", () => {
  it("refill-only path renders the audited note", () => {
    const { container } = render(
      <ComponentsPresentNote componentsPresent={["timing", "completion"]} />,
    );
    expect(container.textContent).toContain(REFILL_ONLY_NOTE);
  });

  it("unscored path renders the matching reason copy", () => {
    const { container } = render(
      <ComponentsPresentNote
        componentsPresent={[]}
        riskLevel="unscored"
        unscoredReason="prn_medication"
      />,
    );
    expect(container.textContent).toContain(
      ADHERENCE_UNSCORED_REASON_COPY.prn_medication,
    );
  });

  it("never renders a banned term across modes", () => {
    const variants: React.ReactNode[] = [
      <ComponentsPresentNote
        key="1"
        componentsPresent={["timing", "completion"]}
      />,
      <ComponentsPresentNote
        key="2"
        componentsPresent={[]}
        riskLevel="unscored"
        unscoredReason="no_completed_cycle"
      />,
      <ComponentsPresentNote
        key="3"
        componentsPresent={["timing", "completion", "dose_confirmation"]}
      />,
    ];
    for (const node of variants) {
      const { container } = render(<>{node}</>);
      const haystack = container.textContent?.toLowerCase() ?? "";
      for (const term of BANNED_TERMS) {
        expect(haystack.includes(term.toLowerCase())).toBe(false);
      }
    }
  });
});
